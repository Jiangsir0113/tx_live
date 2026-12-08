"""Stage branded copies of the bundled WebUI 1.2.0 presentation assets."""

from base64 import b64encode
from importlib.metadata import version
from pathlib import Path

_TEXT_ASSETS = {
    "templates/app.html.j2": 1,
    "templates/frontend_missing.html.j2": 2,
    "static/app/assets/main-Bx5p8oq8.js": 3,
}
_FAVICON = "static/app/favicon.svg"
_OLD_NAME = "Skybrush Server"
_PRODUCT_NAME = "天璇航宇服务器"


def brand_webui_data(datas, work_path: Path, icon_path: Path):
    if version("skybrush-ext-webui") != "1.2.0":
        raise RuntimeError("Review the WebUI branding for the new dependency version")

    pending = {*_TEXT_ASSETS, _FAVICON}
    branded = []
    for filename, destination in datas:
        source = Path(filename)
        relative_path = (Path(destination) / source.name).as_posix()
        asset = relative_path.removeprefix("skybrush_ext_webui/")
        if asset in pending and asset != relative_path:
            target = work_path / asset
            target.parent.mkdir(parents=True, exist_ok=True)
            if asset == _FAVICON:
                image = b64encode(icon_path.read_bytes()).decode("ascii")
                contents = (
                    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192">'
                    f'<image width="192" height="192" href="data:image/png;base64,{image}"/>'
                    '</svg>\n'
                )
            else:
                contents = source.read_text(encoding="utf-8")
                if contents.count(_OLD_NAME) != _TEXT_ASSETS[asset]:
                    raise RuntimeError(f"Unexpected WebUI branding in {asset}")
                contents = contents.replace(_OLD_NAME, _PRODUCT_NAME)
            target.write_text(contents, encoding="utf-8")
            filename = str(target)
            pending.remove(asset)
        branded.append((filename, destination))

    if pending:
        raise RuntimeError(f"Missing WebUI assets: {', '.join(sorted(pending))}")
    return branded
