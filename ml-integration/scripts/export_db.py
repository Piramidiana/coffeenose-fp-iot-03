import csv, os, sqlite3
from datetime import datetime, timezone

cols = ["timestamp_iso","unit_id","sample_id","label","cycle_no","phase",
        "s1","s2","s3","s4","s5","s6","co2_ppm","temp_c","rh_pct",
        "data_origin","message_id","adc_counts"]
os.makedirs("data", exist_ok=True)
out = f"data/coffeenose-export-{datetime.now().strftime('%Y%m%d-%H%M')}.csv"

con = sqlite3.connect("coffeenose.db")
rows = con.execute(
    f"SELECT {','.join(cols)} FROM measurements WHERE data_origin='DEVICE' ORDER BY timestamp_iso ASC"
).fetchall()
con.close()

with open(out, "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(cols)
    for r in rows:
        s = str(r[0]).strip()
        if not s.endswith("Z"):
            dt = datetime.fromisoformat(s)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            s = dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%fZ")
        w.writerow([s] + ["" if v is None else v for v in r[1:]])

print(f"Selesai: {len(rows)} baris DEVICE -> {out}")