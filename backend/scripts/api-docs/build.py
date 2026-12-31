"""Build the same local API reference assets for Docker and host development."""

from hashlib import sha256
from io import BytesIO
from pathlib import Path
from shutil import copyfile
import sys
import tarfile
from urllib.request import urlopen

HERE = Path(__file__).resolve().parent
OUTPUT = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE.parents[1] / ".api-docs"


def download(url: str, digest: str) -> bytes:
    with urlopen(url, timeout=60) as response:
        data = response.read()
    if sha256(data).hexdigest() != digest:
        raise ValueError(f"Checksum mismatch for {url}")
    return data


def unpack(name: str, version: str, digest: str, files: list[str]) -> None:
    url = f"https://registry.npmjs.org/{name}/-/{name}-{version}.tgz"
    with tarfile.open(fileobj=BytesIO(download(url, digest)), mode="r:gz") as archive:
        for path in files:
            source = archive.extractfile("package/" + path)
            if source is None:
                raise ValueError(f"Missing {name} asset: {path}")
            filename = f"{name}-{path}.txt" if path in {"LICENSE", "NOTICE"} else Path(path).name
            (OUTPUT / filename).write_bytes(source.read())


if __name__ == "__main__":
    OUTPUT.mkdir(parents=True, exist_ok=True)
    unpack(
        "swagger-ui-dist", "5.36.0", "685a2b38b5d6eab2dbc096a8596db11cc7409cdb671d2e3bec8f9b017d0d566b",
        ["swagger-ui-bundle.js", "swagger-ui-bundle.js.LICENSE.txt", "swagger-ui.css",
         "favicon-32x32.png", "LICENSE", "NOTICE"],
    )
    unpack(
        "redoc", "2.5.4", "44922df4d0eb45c1b066c09ec251e6bd9bd7ded16bc69e87613337b9d911a56e",
        ["bundles/redoc.standalone.js", "bundles/redoc.standalone.js.LICENSE.txt", "LICENSE"],
    )
    # ReDoc hardcodes a CDN image even when using its standalone distribution.
    logo = "https://cdn.redoc.ly/redoc/logo-mini.svg"
    bundle = OUTPUT / "redoc.standalone.js"
    data = bundle.read_bytes()
    if data.count(logo.encode()) != 1:
        raise ValueError("Check the ReDoc logo URL before updating the bundle")
    (OUTPUT / "logo-mini.svg").write_bytes(download(
        logo, "1dab4315f8de2177b2b2726b29e84a26314c69cd27d692228947c0058793d5a7",
    ))
    bundle.write_bytes(data.replace(logo.encode(), b"./docs-assets/logo-mini.svg"))
    copyfile(HERE / "swagger-init.js", OUTPUT / "swagger-init.js")
