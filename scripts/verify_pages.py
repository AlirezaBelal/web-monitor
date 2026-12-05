"""Check static page asset and navigation targets under the Pages root."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []
        self.ids = set()

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if "id" in values:
            assert values["id"] not in self.ids, values["id"]
            self.ids.add(values["id"])
        for attr in ("href", "src"):
            if attr in values:
                self.links.append(values[attr])


root = Path("docs").resolve()
pages = {}
for path in root.glob("*.html"):
    parser = Links()
    parser.feed(path.read_text(encoding="utf-8"))
    pages[path] = parser
assert {p.name for p in pages} == {
    "index.html", "setup.html", "compare.html", "simulator.html", "about.html"
}
for page, parser in pages.items():
    for value in parser.links:
        link = urlsplit(value)
        if link.scheme or link.netloc:
            assert link.scheme == "https", value
            continue
        target = (page.parent / link.path).resolve() if link.path else page
        assert target.is_relative_to(root) and target.is_file(), (page, value)
        if link.fragment:
            assert link.fragment in pages[target].ids, (page, value)
print(f"Verified links and assets on {len(pages)} static pages")
