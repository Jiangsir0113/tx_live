import sys
from pathlib import Path
from runpy import run_path

from PyInstaller.utils.hooks import (
    collect_all,
    collect_data_files,
    collect_entry_point,
    collect_submodules,
    copy_metadata,
)

packaging_root = Path(SPECPATH).resolve()
project_root = packaging_root.parents[1]
server_root = project_root / "server"
brand_webui_data = run_path(str(packaging_root / "webui_branding.py"))["brand_webui_data"]

datas, extension_imports = collect_entry_point("skybrush.server.ext")
binaries = []
hiddenimports = ["flockwave.server.config", "igrf_model.data", *extension_imports]
hiddenimports.extend(collect_submodules("flockwave.server.ext"))
datas.extend(copy_metadata("flockwave-server", recursive=True))
datas.extend(collect_data_files("flockwave.server"))
datas.extend(collect_data_files("flockwave.spec"))

igrf_data = collect_data_files("igrf_model", includes=["data/igrf13.txt"])
if not igrf_data:
    raise FileNotFoundError("IGRF13 coefficients missing from igrf-model")
datas.extend(igrf_data)

python_license = Path(sys.base_prefix) / "LICENSE.txt"
if python_license.is_file():
    datas.append((str(python_license), "licenses/python"))

for extension in ("skybrush_ext_crazyflie", "skybrush_ext_webui"):
    extension_data, extension_binaries, extension_modules = collect_all(extension)
    if extension == "skybrush_ext_webui":
        extension_data = brand_webui_data(
            extension_data,
            Path(workpath) / "branded-webui",
            project_root / "assets/icons/splash.png",
        )
        datas.append((str(packaging_root / "webui-MIT.txt"), "licenses/webui"))
    datas.extend(extension_data)
    binaries.extend(extension_binaries)
    hiddenimports.extend(extension_modules)

a = Analysis(
    [str(server_root / "src/flockwave/server/__main__.py")],
    binaries=binaries,
    datas=datas,
    hiddenimports=hiddenimports,
)
pyz = PYZ(a.pure)
exe = EXE(pyz, a.scripts, [], exclude_binaries=True, name="skybrushd", console=True)
collect = COLLECT(exe, a.binaries, a.datas, name="skybrushd", upx=False)
