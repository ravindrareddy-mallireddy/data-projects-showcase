"""Build site/data.js from the two projects' clean tables (aggregates only, no row-level data).

Run from this folder:  python3 tools/build_data.py
Reads ../nhs-rtt/data/clean and ../home-heating-epc/data/clean.
"""
import csv, json, pathlib, collections

ROOT = pathlib.Path(__file__).resolve().parent.parent
NHS = ROOT.parent / "nhs-rtt" / "data" / "clean"
EPC = ROOT.parent / "home-heating-epc" / "data" / "clean"


def pretty(name):
    n = name.title().replace("Nhs", "NHS").replace(" And ", " and ").replace(" Of ", " of ").replace(" The ", " the ")
    return n


def nhs():
    months = sorted({r["month"] for r in csv.DictReader(open(NHS / "fact_rtt.csv"))})
    mi = {m: i for i, m in enumerate(months)}
    names = {r["provider_code"]: pretty(r["provider_name"]) for r in csv.DictReader(open(NHS / "dim_provider.csv"))}
    specs = {r["specialty_code"]: r["specialty_name"].replace(" Service", "") for r in csv.DictReader(open(NHS / "dim_specialty.csv"))}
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


data = {"nhs": nhs(), "epc": epc()}
out = ROOT / "site"
out.mkdir(exist_ok=True)
(out / "data.js").write_text("window.DATA=" + json.dumps(data, separators=(",", ":")) + ";\n")
t = data["nhs"]["trusts"]
print("trusts", len(t), "months", len(data["nhs"]["months"]), "districts", len(data["epc"]) - 1)
print("RK5 latest", t["RK5"]["tot"][-1], t["RK5"]["o52"][-1], "| NG", data["epc"]["NG"]["n"], data["epc"]["NG"]["below"], data["epc"]["NG"]["cost"], data["epc"]["NG"]["reach"] / data["epc"]["NG"]["below"])
print("data.js bytes", (out / "data.js").stat().st_size)
