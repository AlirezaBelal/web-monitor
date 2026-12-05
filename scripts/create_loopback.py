"""Create an isolated, disposable first-run exercise without replacing files."""
import json
from pathlib import Path


def main() -> int:
    root = Path("signal-ledger-demo")
    template = Path(__file__).resolve().parents[1] / "config.example.json"
    config = json.loads(template.read_text(encoding="utf-8"))
    config["health_file"] = str(root / "health.json")
    config["targets"][0]["state_file"] = str(root / "state.json")
    try:
        root.mkdir(mode=0o700)
    except FileExistsError:
        print("signal-ledger-demo already exists. Existing files were left untouched.")
        return 2
    demo = root / "demo"
    demo.mkdir(mode=0o700)
    with (demo / "index.html").open("x", encoding="utf-8") as source:
        source.write("<main>Initial value</main>\n")
    with (root / "config.json").open("x", encoding="utf-8") as source:
        json.dump(config, source, indent=2)
    print("Created signal-ledger-demo. Run the server and CLI from the repository root.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
