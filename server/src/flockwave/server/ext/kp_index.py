"""Extension that registers a weather provider that provides planetary K-index
values from a chosen data source.
"""

from bisect import bisect_right
from collections.abc import Awaitable, Callable, Sequence
from datetime import datetime, timedelta, timezone
from time import monotonic
from typing import ClassVar, Literal

import httpx
from flockwave.gps.vectors import GPSCoordinate
from pydantic import BaseModel, Field
from trio import Lock, TooSlowError, fail_after, sleep_forever

from flockwave.server.model.weather import Weather, WeatherProviderError

_KP_INTERVAL = 3 * 60 * 60
_NOAA_SAMPLE_MAX_AGE = 10 * 60
_SOURCE_TIMEOUT = 1.75
_CACHE_DURATION = 30 * 60
_RETRY_DELAY = 60


class KpIndexConfig(BaseModel):
    """Configuration model for the Kp-index extension."""

    source: Literal["potsdam", "noaa"] = Field(
        default="potsdam",
        title="Data source to use",
        json_schema_extra={
            "options": {
                "enum_titles": [
                    "GFZ German Research Centre for Geosciences, Germany",
                    "NOAA Space Weather Prediction Center, USA",
                ]
            }
        },
    )


class KpIndexData:
    """Object representing the last Kp-index data downloaded from a data source.
    A single download typically yields Kp-index values for several dates; this
    class stores the entire download in parsed format and returns the Kp-index
    value for a given date if the downloaded data contains the date.
    """

    INVALID: ClassVar["KpIndexData"]

    _timestamps: Sequence[int]
    """Sorted start times of the Kp-index estimates."""

    _values: Sequence[float]
    """List of Kp-index values, one value for each timestamp in the timestamp
    array.
    """

    @classmethod
    def from_samples(cls, samples: Sequence[tuple[int, float]], *, valid_for: int):
        """Creates a dataset from estimate timestamps, values and validity."""
        result = cls(valid_for=valid_for)
        if samples:
            result._timestamps, result._values = zip(*sorted(samples))
        return result

    def __init__(self, *, valid_for: int = 0):
        """Constructor.

        Creates an empty object that does not contain a Kp-index for any of the
        dates.
        """
        self._timestamps = []
        self._values = []
        self._valid_for = valid_for

    def get_sample(self, timestamp: int) -> tuple[float, int] | None:
        """Returns the Kp-index value and its expiry if valid at the given time."""
        index = bisect_right(self._timestamps, timestamp) - 1
        if index >= 0:
            expires_at = self._timestamps[index] + self._valid_for
            if timestamp < expires_at:
                return self._values[index], expires_at
        return None


KpIndexData.INVALID = KpIndexData()

data_lock: Lock = Lock()
last_data: KpIndexData = KpIndexData.INVALID
next_fetch_at: float = monotonic() - 1
selected_data_provider: str = ""

data_providers: dict[str, Callable[[], Awaitable[KpIndexData]]] = {}
"""Mapping from data source names to callables returning Kp-index data."""


async def fetch_kp_index_now(timestamp: int) -> None:
    """Refreshes the Kp-index data, trying the configured source first."""
    global next_fetch_at, last_data

    selected = selected_data_provider
    if not selected:
        return

    async with data_lock:
        if selected != selected_data_provider or monotonic() < next_fetch_at:
            return

        alternate = "noaa" if selected == "potsdam" else "potsdam"
        for source in (selected, alternate):
            try:
                with fail_after(_SOURCE_TIMEOUT):
                    data = await data_providers[source]()
            except (httpx.HTTPError, TooSlowError, ValueError):
                continue

            sample = data.get_sample(timestamp)
            if sample is not None:
                if selected_data_provider == selected:
                    _, expires_at = sample
                    last_data = data
                    next_fetch_at = monotonic() + min(
                        _CACHE_DURATION, expires_at - timestamp
                    )
                return

        if selected_data_provider == selected:
            next_fetch_at = monotonic() + _RETRY_DELAY


async def _fetch_from_http(url: str) -> httpx.Response:
    """Fetches the Kp-index feed and raises on errors."""
    async with httpx.AsyncClient() as client:
        response = await client.get(url, follow_redirects=True)
        response.raise_for_status()
        return response


async def _fetch_kp_index_from_noaa() -> KpIndexData:
    """Fetches an up-to-date Kp-index data from the NOAA data source
    and returns it.
    """
    entries: list[tuple[int, float]] = []

    url = "https://services.swpc.noaa.gov/json/planetary_k_index_1m.json"
    rows = (await _fetch_from_http(url)).json()
    if not isinstance(rows, list):
        raise ValueError("Invalid NOAA Kp-index response")

    for entry in rows:
        if not isinstance(entry, dict):
            continue

        time_tag, kp_index = entry.get("time_tag"), entry.get("estimated_kp")
        if not isinstance(time_tag, str) or not isinstance(kp_index, (int, float)):
            continue
        try:
            date = datetime.fromisoformat(time_tag)
        except ValueError:
            continue

        if 0 <= kp_index <= 9:
            if date.tzinfo is None:
                date = date.replace(tzinfo=timezone.utc)
            entries.append((int(date.timestamp()), kp_index))

    return KpIndexData.from_samples(entries, valid_for=_NOAA_SAMPLE_MAX_AGE)


async def _fetch_kp_index_from_potsdam() -> KpIndexData:
    """Fetches an up-to-date Kp-index data from the GFZ data source in Potsdam
    and returns it.
    """
    entries: list[tuple[int, float]] = []

    url = "https://kp.gfz.de/fileadmin/files_for_gfz_cms/Kp_ap_nowcast.txt"
    lines = (await _fetch_from_http(url)).text.splitlines()
    epoch = datetime(1932, 1, 1, tzinfo=timezone.utc)

    for line in lines:
        # Ignore empty and comment lines
        line = line.strip()
        if not line or line.startswith("#"):
            continue

        # Keep only lines that contain at least 8 columns as the Kp index
        # is in the 8th column
        parts = line.split()
        if len(parts) < 8:
            continue

        # The seventh column gives the midpoint in days since 1932-01-01 UTC.
        try:
            kp_index = float(parts[7])
            dt = epoch + timedelta(days=float(parts[6]))
        except (OverflowError, ValueError):
            continue
        if 0 <= kp_index <= 9:
            entries.append((int(dt.timestamp()) - _KP_INTERVAL // 2, kp_index))

    return KpIndexData.from_samples(entries, valid_for=_KP_INTERVAL)


async def provide_kp_index(weather: Weather, position: GPSCoordinate | None) -> None:
    """Extends the given weather object with the planetary Kp index estimate
    at the timestamp corresponding to the weather object.
    """
    if getattr(weather, "kpIndex", None) is not None:
        return

    timestamp = int(weather.timestamp)
    if monotonic() >= next_fetch_at:
        await fetch_kp_index_now(timestamp)

    sample = last_data.get_sample(timestamp)
    if sample is None:
        raise WeatherProviderError("Current Kp index unavailable")
    kp_index, _ = sample
    weather.kpIndex = kp_index  # type: ignore


def set_selected_data_provider(value: str | None) -> None:
    """Sets the data provider that we use to retrieve the Kp index estimate from.
    Invalidates data fetched earlier if the data provider changes.
    """
    global selected_data_provider, last_data, next_fetch_at

    value = value or ""

    if selected_data_provider == value:
        return

    last_data = KpIndexData.INVALID
    next_fetch_at = monotonic() - 1
    selected_data_provider = value


async def run(app, configuration: KpIndexConfig):
    set_selected_data_provider(configuration.source)

    id = f"kpIndex:{selected_data_provider}"

    try:
        with app.import_api("weather").use_provider(provide_kp_index, id=id):
            await sleep_forever()
    finally:
        set_selected_data_provider(None)


data_providers.update(
    noaa=_fetch_kp_index_from_noaa, potsdam=_fetch_kp_index_from_potsdam
)
dependencies = ("weather",)
description = "Weather provider that provides planetary K-index values"
schema = KpIndexConfig
