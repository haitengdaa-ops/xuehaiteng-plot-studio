"""R03c source lineage audit. Standard library only; input workbook not distributed.
Reads original XLSX XML values without changing cells. No fitting or simulation.
"""
import argparse, hashlib, json, math, zipfile
from pathlib import Path
import xml.etree.ElementTree as ET

p=argparse.ArgumentParser()
p.add_argument("--workbook",type=Path,required=True)
p.add_argument("--archive",type=Path,default=Path(__file__).resolve().parents[1]/"src/data/n2ecbmV3.json")
args=p.parse_args()
raw=json.loads(args.archive.read_text(encoding="utf-8"))
M=raw["fixed"]["MINF_mL"]
eta=raw["paramsB1"]["eta_flow"]
print("workbook_sha256",hashlib.sha256(args.workbook.read_bytes()).hexdigest())
def fp(vals,scale):
    h=0
    for x in vals:
        h=(h*1009+math.floor((x if x is not None else 0)*scale+.5))%1000000007
    return h
ns={"m":"http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
with zipfile.ZipFile(args.workbook) as book:
    names=[s.attrib["name"] for s in ET.fromstring(book.read("xl/workbook.xml")).find("m:sheets",ns)]
    for i,name in enumerate(names,1):
        if name not in raw["cases"]: continue
        root=ET.fromstring(book.read(f"xl/worksheets/sheet{i}.xml"))
        rows={}
        for row in root.findall("m:sheetData/m:row",ns):
            if row.attrib["r"]=="1": continue
            d={}
            for cell in row:
                v=cell.find("m:v",ns)
                if v is None or v.text is None or cell.attrib.get("t") in ("s","str","inlineStr"): continue
                d[cell.attrib["r"].rstrip("0123456789")]=float(v.text)
            if "A" in d: rows[int(d["A"])]=d
        assert sorted(rows)==list(range(1,18002)),name
        a=raw["cases"][name]
        assert a["tMin"]==list(range(0,301,4))
        sample=[rows[60*t+1] for t in a["tMin"]]
        matched=[fp([d.get(col) for d in sample],100)==fp(a[key],100) for col,key in (("C","qIn"),("D","ch4Exp"),("F","qMixExp"))]
        missing_match=all((d.get("F") is None)==(v is None) for d,v in zip(sample,a["qMixExp"]))
        assert all(matched) and missing_match,name
        acc=[0.];vin=vn=0.
        raw_R_error=[]
        for t in range(1,18001):
            d=rows[t]
            vin+=d["C"]/60
            vn+=d["F"]*(1-d["D"]/100)/60
            acc.append(acc[-1]+d["F"]*d["D"]/100/60/M)
            if "B" in d:raw_R_error.append(abs(acc[-1]-d["B"]))
        P=[d["G"] for d in rows.values() if "G" in d]
        print(json.dumps(dict(case=name,records=len(rows),recovery_records=sum("B" in d for d in rows.values()),fingerprints=matched,missing_outlet_match=missing_match,
            recovery_fingerprint_match=fp(acc[::240],10000)==fp(a["rExp"],10000),
            max_archived_R_difference_pp=100*max(abs(x-y) for x,y in zip(acc[::240],a["rExp"])),
            max_workbook_B_difference_pp=100*max(raw_R_error),
            Qin_mL=vin,N2out_mL=vn,R300=acc[-1],eta_min_conditional=vn/vin,N2_deficit_eta=vn-eta*vin,
            P_in_min=min(P) if P else None,P_in_max=max(P) if P else None)))
