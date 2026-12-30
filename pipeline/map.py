"""Convert Natural Earth 1:50m admin 1 boundaries to SVG paths for the dispatch map."""

import json
from pathlib import Path
import sys


def project(lon, lat):
    return round((lon + 74.5) * 10, 1), round((5.5 - lat) * 10, 1)


def outline(ring):
    points = []
    for coordinate in ring:
        point = project(*coordinate[:2])
        if not points or point != points[-1]:
            points.append(point)
    return "M" + " ".join(f"{x:g},{y:g}" for x, y in points) + "Z"


def states(source):
    for feature in source["features"]:
        info, shape = feature["properties"], feature["geometry"]
        if info["adm0_a3"] != "BRA":
            continue
        polygons = shape["coordinates"]
        if shape["type"] == "Polygon":
            polygons = [polygons]
        x, y = project(info["longitude"], info["latitude"])
        yield info["postal"], {
            "name": info["name"], "x": x, "y": y,
            "path": "".join(outline(polygon[0]) for polygon in polygons),
        }


if __name__ == "__main__":
    boundaries = dict(states(json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))))
    if len(boundaries) != 27:
        raise ValueError("Expected 26 states and the Federal District")
    target = Path(__file__).resolve().parents[1] / "web/src/brazil.json"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(boundaries, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
