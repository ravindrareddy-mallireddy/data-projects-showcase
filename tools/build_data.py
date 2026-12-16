"""Build site/data.js from the three projects' clean tables (aggregates only, no row-level data).

Run from this folder:  python3 tools/build_data.py
Reads ../nhs-rtt/data/clean, ../home-heating-epc/data/clean and ../m1-freight-webtris/data/clean (read only).
"""
import csv, json, pathlib, collections

ROOT = pathlib.Path(__file__).resolve().parent.parent
NHS = ROOT.parent / "nhs-rtt" / "data" / "clean"
EPC = ROOT.parent / "home-heating-epc" / "data" / "clean"
M1 = ROOT.parent / "m1-freight-webtris" / "data" / "clean"


def pretty(name):
    """Trust names arrive already tidied by nhs-rtt/scripts/02_clean.py."""
    return name


def short_specialty(name):
    """'General Surgery Service' -> 'General Surgery'; 'Other - Medical Services' -> 'Other medical'."""
    if name.startswith("Other - "):
        rest = name[len("Other - "):].removesuffix(" Services")
        return "Other" if rest == "Other" else "Other " + rest.lower()
    return name.removesuffix(" Service")


def nhs():
    months = sorted({r["month"] for r in csv.DictReader(open(NHS / "fact_rtt.csv"))})
    mi = {m: i for i, m in enumerate(months)}
    names = {r["provider_code"]: pretty(r["provider_name"]) for r in csv.DictReader(open(NHS / "dim_provider.csv"))}
    specs = {r["specialty_code"]: short_specialty(r["specialty_name"]) for r in csv.DictReader(open(NHS / "dim_specialty.csv"))}
    n = len(months)
    tot = collections.defaultdict(lambda: [0] * n)
    o52 = collections.defaultdict(lambda: [0] * n)
    w18 = collections.defaultdict(lambda: [0] * n)
    seen = collections.defaultdict(lambda: [False] * n)
    eng = {"tot": [0] * n, "o52": [0] * n, "w18": [0] * n}
    spec_last = collections.defaultdict(lambda: collections.defaultdict(lambda: [0, 0]))
    last = months[-1]
    for r in csv.DictReader(open(NHS / "fact_rtt.csv")):
        p, i, v = r["provider_code"], mi[r["month"]], int(r["pathways"])
        tot[p][i] += v; eng["tot"][i] += v; seen[p][i] = True
        if r["band"] == "52+ weeks":
            o52[p][i] += v; eng["o52"][i] += v
        if r["band"] == "0-18 weeks":
            w18[p][i] += v; eng["w18"][i] += v
        if r["month"] == last:
            s = spec_last[p][specs[r["specialty_code"]]]
            s[0] += v
            if r["band"] == "52+ weeks":
                s[1] += v
    trusts = {}
    for p in sorted(tot, key=lambda c: names[c]):
        ok = seen[p]
        if not ok[-1]:
            continue  # only trusts that reported in the latest month
        trusts[p] = {
            "name": names[p],
            "tot": [tot[p][i] if ok[i] else None for i in range(n)],
            "o52": [o52[p][i] if ok[i] else None for i in range(n)],
            "w18": [w18[p][i] if ok[i] else None for i in range(n)],
            "spec": sorted(([k, v[0], v[1]] for k, v in spec_last[p].items()), key=lambda x: -x[2]),
        }
    return {"months": months, "england": eng, "trusts": trusts, "home": "RK5"}


def epc():
    dist = {r["district"]: r for r in csv.DictReader(open(EPC / "dim_district.csv"))}
    rate = {"Electricity": 0.2632, "Mains gas": 0.0797}
    BANDS = "ABCDEFG"
    d = collections.defaultdict(lambda: {"n": 0, "below": 0, "bands": collections.Counter(), "heat": collections.Counter(),
                                          "age": collections.defaultdict(lambda: [0, 0]), "reach": 0, "cost": 0.0, "priced": 0,
                                          "co2": 0.0, "co2n": 0})
    ng = None
    for r in csv.DictReader(open(EPC / "fact_property.csv")):
        for key in (r["district"], "NG"):
            x = d[key]
            x["n"] += 1
            below = r["energy_band"] in "DEFG"
            x["bands"][r["energy_band"]] += 1
            x["heat"][r["heating_type"]] += 1
            a = x["age"][r["construction_age_band"]]
            a[0] += 1
            if below:
                x["below"] += 1; a[1] += 1
                if r["potential_band"] in "ABC":
                    x["reach"] += 1
            if r["annual_kwh"] and r["fuel_class"] in rate:
                x["cost"] += float(r["annual_kwh"]) * rate[r["fuel_class"]]; x["priced"] += 1
            if r["co2_tonnes"]:
                x["co2"] += float(r["co2_tonnes"]); x["co2n"] += 1
    out = {}
    for k, x in d.items():
        out[k] = {
            "n": x["n"], "below": x["below"], "reach": x["reach"],
            "bands": [x["bands"][b] for b in BANDS],
            "heat": dict(x["heat"].most_common()),
            "age": {a: v for a, v in x["age"].items()},
            "cost": round(x["cost"] / x["priced"]) if x["priced"] else None,
            "co2": round(x["co2"] / x["co2n"], 1) if x["co2n"] else None,
        }
        if k in dist:
            out[k].update({"lat": float(dist[k]["latitude"]), "lon": float(dist[k]["longitude"]), "las": dist[k]["local_authorities"]})
    return out


def freight():
    import datetime
    sites = {r["site_id"]: r for r in csv.DictReader(open(M1 / "dim_site.csv"))}
    sections = sorted({r["section"] for r in sites.values()}, key=lambda x: int([r for r in sites.values() if r["section"] == x][0]["section_order"]))
    _k = collections.defaultdict(list)
    for r in sites.values():
        _k[r["section"]].append(float(r["section_km"]))
    km = {s: round(sum(v) / len(v), 3) for s, v in _k.items()}  # road km, mean of the two carriageways
    dirs = ["Northbound", "Southbound"]
    months = []
    cell = collections.defaultdict(lambda: [0] * 7)   # (dir, section, dow, hour) -> sums
    mcell = collections.defaultdict(lambda: [0] * 7)  # (dir, daytype, month)
    for r in csv.DictReader(open(M1 / "fact_traffic_hourly.csv")):
        st = sites[r["site_id"]]
        d = dirs.index(st["direction"]); sec = sections.index(st["section"])
        dt = datetime.date.fromisoformat(r["date"]); dow = dt.weekday(); mon = r["date"][:7]
        if mon not in months:
            months.append(mon)
        v = [int(r["vehicles"]), int(r["hgv"]), int(r["intervals"]), int(r["slow_intervals"]), int(r["hgv_slow"]), float(r["hgv_delay_hours"]), 0]
        for tgt in (cell[(d, sec, dow, int(r["hour"]))], mcell[(d, 0 if dow < 5 else 1, mon)]):
            for i in range(6):
                tgt[i] += v[i]
    months.sort()
    rows = [[k[0], k[1], k[2], k[3]] + [round(x, 3) if i == 5 else x for i, x in enumerate(v[:6])] for k, v in sorted(cell.items())]
    mrows = [[k[0], k[1], months.index(k[2])] + [round(x, 3) if i == 5 else x for i, x in enumerate(v[:6])] for k, v in sorted(mcell.items())]
    return {"sections": sections, "km": [km[x] for x in sections], "months": months, "rate": 89.09, "rows": rows, "mrows": mrows}


data = {"nhs": nhs(), "epc": epc(), "m1": freight()}
out = ROOT / "site"
out.mkdir(exist_ok=True)
(out / "data.js").write_text("window.DATA=" + json.dumps(data, separators=(",", ":")) + ";\n")
t = data["nhs"]["trusts"]
print("trusts", len(t), "months", len(data["nhs"]["months"]), "districts", len(data["epc"]) - 1)
print("RK5 latest", t["RK5"]["tot"][-1], t["RK5"]["o52"][-1], "| NG", data["epc"]["NG"]["n"], data["epc"]["NG"]["below"], data["epc"]["NG"]["cost"], data["epc"]["NG"]["reach"] / data["epc"]["NG"]["below"])
m=data["m1"]; print("m1 rows", len(m["rows"]), "delay", round(sum(r[9] for r in m["rows"])), "hgv", sum(r[5] for r in m["rows"]), "veh", sum(r[4] for r in m["rows"]))
print("data.js bytes", (out / "data.js").stat().st_size)
