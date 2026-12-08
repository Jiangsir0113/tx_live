"""TX Live local firmware maintenance for ArduPilot USB bootloaders.

Protocol reference: ArduPilot Tools/AP_Bootloader/bl_protocol.cpp and
Tools/scripts/uploader.py. The client uses the internal-flash, CRC-verified
portion of the public protocol.
"""

from __future__ import annotations

import argparse
import json
import os
import re
from base64 import b64decode
from binascii import Error as Base64Error
from contextlib import ExitStack
from dataclasses import asdict, dataclass
from hashlib import sha256
from pathlib import Path
from zlib import crc32, decompressobj, error as ZlibError

from serial import Serial, SerialException
from serial.tools.list_ports import comports

MAX_IMAGE_SIZE = 32 * 1024 * 1024
MAX_FILE_SIZE = 48 * 1024 * 1024
PACKET_SIZE = 64


class FirmwareError(Exception):
    """Failure with a stable error code consumed by the desktop UI."""


@dataclass(frozen=True)
class ImageMetadata:
    boardId: int
    boardRevision: int | None
    size: int
    sha256: str
    name: str
    version: str


def open_image(path: Path) -> tuple[ImageMetadata, bytes]:
    with path.open("rb") as stream:
        raw = stream.read(MAX_FILE_SIZE + 1)
    if not raw or len(raw) > MAX_FILE_SIZE:
        raise FirmwareError("fileSize")

    try:
        apj = json.loads(raw)
        if not isinstance(apj, dict) or apj.get("magic") != "APJFWv1":
            raise FirmwareError("format")

        board_id = apj.get("board_id")
        revision = apj.get("board_revision")
        size = apj.get("image_size")
        if type(board_id) is not int or not 0 < board_id <= 0xFFFFFFFF:
            raise FirmwareError("format")
        if revision is not None and (
            type(revision) is not int or not 0 <= revision <= 0xFFFFFFFF
        ):
            raise FirmwareError("format")
        if type(size) is not int or not 0 < size <= MAX_IMAGE_SIZE:
            raise FirmwareError("imageSize")
        if apj.get("extf_image_size", 0) != 0:
            raise FirmwareError("externalFlash")
        if apj.get("extf_image"):
            external = decompressobj()
            if (
                external.decompress(b64decode(apj["extf_image"], validate=True), 1)
                or not external.eof
                or external.unused_data
            ):
                raise FirmwareError("externalFlash")
        maximum = apj.get("image_maxsize", MAX_IMAGE_SIZE)
        if type(maximum) is not int or size > maximum:
            raise FirmwareError("imageSize")

        compressed = b64decode(apj["image"], validate=True)
        decoder = decompressobj()
        image = decoder.decompress(compressed, size + 1)
        if len(image) != size or not decoder.eof or decoder.unused_data:
            raise FirmwareError("imageSize")
    except (KeyError, TypeError, ValueError, UnicodeError, Base64Error, ZlibError):
        raise FirmwareError("format") from None

    metadata = ImageMetadata(
        boardId=board_id,
        boardRevision=revision,
        size=size,
        sha256=sha256(raw).hexdigest(),
        name=str(apj.get("summary") or apj.get("description") or "")[:120],
        version=str(apj.get("version") or "")[:80],
    )
    return metadata, image + b"\xff" * (-size % 4)


@dataclass(frozen=True)
class Device:
    boardId: int
    boardRevision: int
    bootloaderRevision: int
    flashSize: int


class Bootloader:
    def __init__(self, port: Serial):
        self.port = port

    def _exchange(self, command: bytes, length: int = 0, timeout: float = 2):
        packet = command + b"\x20"
        self.port.timeout = timeout
        if self.port.write(packet) != len(packet):
            raise FirmwareError("serial")
        reply = self.port.read(length + 2)
        if len(reply) != length + 2 or reply[-2:] != b"\x12\x10":
            raise FirmwareError("bootloader")
        return int.from_bytes(reply[:length], "little")

    def identify(self, metadata: ImageMetadata, size: int) -> Device:
        self.port.reset_input_buffer()
        self._exchange(b"\x21")
        revision = self._exchange(b"\x22\x01", 4)
        if not 3 <= revision <= 5:
            raise FirmwareError("bootloaderRevision")
        board = self._exchange(b"\x22\x02", 4)
        board_revision = self._exchange(b"\x22\x03", 4)
        flash_size = self._exchange(b"\x22\x04", 4)
        if board != metadata.boardId or (
            metadata.boardRevision is not None
            and metadata.boardRevision != board_revision
        ):
            raise FirmwareError("boardMismatch")
        if not size <= flash_size <= MAX_IMAGE_SIZE or flash_size % 4:
            raise FirmwareError("flashSize")
        return Device(board, board_revision, revision, flash_size)

    def program(self, image: bytes, device: Device, report):
        report("erasing", 0)
        self._exchange(b"\x23", timeout=30)

        written_percent = 0
        for offset in range(0, len(image), PACKET_SIZE):
            chunk = image[offset : offset + PACKET_SIZE]
            self._exchange(b"\x27" + bytes([len(chunk)]) + chunk)
            percent = min(95, (offset + len(chunk)) * 95 // len(image))
            if percent != written_percent:
                report("writing", percent)
                written_percent = percent

        report("verifying", 97)
        padded_image = image.ljust(device.flashSize, b"\xff")
        # The bootloader uses reflected CRC32 without the usual initial or
        # final complement, and includes the unused flash space as 0xff.
        expected = crc32(padded_image, 0xFFFFFFFF) ^ 0xFFFFFFFF
        if self._exchange(b"\x29", 4, timeout=12) != expected:
            raise FirmwareError("crc")

        # The ArduPilot bootloader holds the leading flash words until BOOT.
        # This command commits the verified application and lets it start.
        report("finalizing", 99)
        self._exchange(b"\x30", timeout=12)
        report("complete", 100)


def _list_ports():
    return {
        port.device.upper(): port
        for port in comports()
        if re.fullmatch(r"COM[1-9][0-9]{0,3}", port.device, re.IGNORECASE)
        and port.vid is not None
        and port.pid is not None
    }


def _report(status: str, **details):
    print(json.dumps({"status": status, **details}), flush=True)


def _error_code(error: Exception, fallback: str):
    return str(error) if isinstance(error, FirmwareError) else fallback


def prepare_batch(
    ports: list[str], metadata: ImageMetadata, image: bytes, *, program: bool
):
    if not ports or len(set(ports)) != len(ports):
        raise FirmwareError("ports")

    available = _list_ports()
    ready = {}
    failures = 0
    with ExitStack() as sessions:
        for name in ports:
            try:
                if name not in available:
                    raise FirmwareError("portUnavailable")
                connection = Serial(baudrate=115200, write_timeout=2)
                connection.dtr = False
                connection.rts = False
                connection.port = name
                connection.open()
                sessions.callback(connection.close)
                bootloader = Bootloader(connection)
                device = bootloader.identify(metadata, len(image))
                ready[name] = (bootloader, device)
                _report("ready", port=name, device=asdict(device))
            except (FirmwareError, SerialException, OSError) as error:
                failures += 1
                _report("failed", port=name, error=_error_code(error, "serial"))

        if failures or not program:
            return failures

        for name, (bootloader, device) in ready.items():
            def progress(status: str, percent: int, port=name):
                _report(status, port=port, percent=percent)

            try:
                if bootloader.identify(metadata, len(image)) != device:
                    raise FirmwareError("boardMismatch")
                bootloader.program(image, device, progress)
            except (FirmwareError, SerialException, OSError) as error:
                failures += 1
                _report("failed", port=name, error=_error_code(error, "serial"))

    return failures


def main(argv: list[str]):
    parser = argparse.ArgumentParser(prog="skybrushd --tx-apj")
    subcommands = parser.add_subparsers(dest="command", required=True)
    subcommands.add_parser("list")
    for command in ("inspect", "check", "update"):
        subparser = subcommands.add_parser(command)
        subparser.add_argument("file", type=Path)
        if command in ("check", "update"):
            subparser.add_argument("sha256")
            subparser.add_argument("ports", nargs="+")

    options = parser.parse_args(argv)
    try:
        if options.command == "list":
            _report(
                "ports",
                ports=[
                    {"port": name, "description": port.description}
                    for name, port in sorted(_list_ports().items())
                ],
            )
        else:
            metadata, image = open_image(options.file)
            if options.command == "inspect":
                _report("image", image=asdict(metadata))
                return 0
            if os.name != "nt":
                raise FirmwareError("platform")
            if metadata.sha256 != options.sha256:
                raise FirmwareError("fileChanged")
            failures = prepare_batch(
                [port.upper() for port in options.ports],
                metadata,
                image,
                program=options.command == "update",
            )
            _report("finished", failures=failures)
            return int(failures > 0)
    except (FirmwareError, OSError) as error:
        _report("failed", error=_error_code(error, "fileRead"))
        return 1
    return 0
