"""Sanity checks: prints the signal behind every planted scenario so we know the
analytics layer has something real to find."""

import glob
from pathlib import Path

import pandas as pd

DATA = Path(__file__).resolve().parent.parent / "data"


def load(name):
    files = glob.glob(str(DATA / name / "**" / "*.parquet"), recursive=True)
    return pd.concat((pd.read_parquet(f) for f in files), ignore_index=True)


o = load("orders")
it = load("order_items")
f = load("funnel_daily")
av = load("store_availability")
pos = load("pos_orders")
st = load("settlements")
sd = load("staff_deductions")
d = o[o.status == "delivered"].copy()
d["month"] = d.business_date.str[:7]

print("== Overview ==")
days = o.groupby(o.business_date.str[:7]).business_date.nunique()
m = d.groupby("month").agg(net=("net_sales", "sum"), orders=("order_id", "count"))
m["daily_net"] = (m.net / days).round(0)
m["daily_orders"] = (m.orders / days).round(0)
print(m[["daily_orders", "daily_net"]])
print("AOV", round(d.net_sales.mean(), 1), "| cancel %", round((o.status == "cancelled").mean() * 100, 2),
      "| comp %", round((d.compensation_amount > 0).mean() * 100, 2), "| rating", round(d.rating.mean(), 2))

print("\n== Platform cost as % of net sales (after discount) ==")
g = d.groupby("platform").agg(net=("net_sales", "sum"), com=("commission_amount", "sum"),
                              fee=("delivery_contribution", "sum"), sub=("subscriber_delivery_fee", "sum"),
                              disc=("discount_restaurant_funded", "sum"))
g["cost_pct"] = ((g.com + g.fee + g["sub"] + g.disc) / g.net * 100).round(1)
print(g["cost_pct"].sort_values())

print("\n1) Quality issue - Rawdah 5-19 Oct")
r = d[d.branch == "Rawdah"].assign(win=lambda x: x.business_date.between("2026-10-05", "2026-10-19"))
print(r.groupby("win").agg(comp_rate=("compensation_amount", lambda s: (s > 0).mean()),
                           rating=("rating", "mean"), prep=("prep_time_min", "mean")).round(3))

print("\n2) White Friday promo - Smash House on Keeta")
p = o[(o.brand == "Smash House") & (o.platform == "Keeta")].groupby("business_date").size()
print(p["2026-11-17":"2026-11-24"].to_dict())

print("\n3) Outage Narjis 14 Sep:", len(o[(o.branch == "Narjis") & (o.business_date == "2026-09-14")]), "orders")
print("4) National day 23 Sep orders:", (o.business_date == "2026-09-23").sum(),
      "vs avg Wed in Sep:", int(o[pd.to_datetime(o.business_date).dt.weekday.eq(2) & o.business_date.str.startswith("2026-09")]
                                  .groupby("business_date").size().mean()))

print("\n5) Keeta contract renewal 1 Dec (Central)")
k = d[(d.platform == "Keeta") & (d.branch != "Khobar")].assign(after=lambda x: x.business_date >= "2026-12-01")
kk = k.groupby("after").agg(net=("net_sales", "sum"), com=("commission_amount", "sum"), fee=("delivery_contribution", "sum"))
kk["comm_pct"] = (kk.com / kk.net * 100).round(1); kk["fee_pct"] = (kk.fee / kk.net * 100).round(1)
kk["total_pct"] = kk.comm_pct + kk.fee_pct
print(kk[["comm_pct", "fee_pct", "total_pct"]])

print("\n6) Drink add-on pushes Keeta orders into a higher tier")
kt = d[(d.platform == "Keeta") & d.has_drink & (d.branch != "Khobar")].copy()
edges = [0, 35, 45, 60, 75, 10 ** 6]
kt["tier_with"] = pd.cut(kt.gross_sales, edges, right=False)
kt["tier_without"] = pd.cut(kt.basket_without_drinks, edges, right=False)
print("orders with drink:", round(d[d.platform == "Keeta"].has_drink.mean() * 100, 1), "%",
      "| of those, moved up a tier because of the drink:", round((kt.tier_with != kt.tier_without).mean() * 100, 1), "%")

print("\n7) Integration outage Aziziyah 27 Oct 18-23h -> missing in POS")
dd = d[(d.branch == "Aziziyah") & (d.business_date == "2026-10-27")]
print("delivered on apps:", len(dd), "| found in POS:", dd.platform_order_no.isin(pos.platform_order_no).sum())
print("total delivered orders missing in POS:", (~d.platform_order_no.isin(pos.platform_order_no)).sum())

print("\n8) Price change not applied in POS (HungerStation, Crust & Co. Chicken Ranch from 15 Aug)")
mg = d.merge(pos, on="platform_order_no", suffixes=("", "_pos"))
mg["diff"] = (mg.gross_sales - mg.pos_gross_total).round(2)
print("orders with amount mismatch:", (mg["diff"] != 0).sum(), "| total diff SAR:", round(mg["diff"].sum(), 2))

print("\n9) Malqa early closing from 1 Nov - offline minutes/day")
a = av[av.branch == "Malqa"].assign(after=lambda x: x.business_date >= "2026-11-01")
print(a.groupby("after").offline_minutes.mean().round(1))

print("\n10) Jahez new-customer share by month")
jn = o[o.platform == "Jahez"].groupby(o.business_date.str[:7]).is_new_customer.mean().round(3)
print(jn.to_dict())

print("\n11) HungerStation cart->checkout conversion")
hs = f[f.platform == "HungerStation"].assign(win=lambda x: x.business_date.between("2026-12-08", "2026-12-21"))
hh = hs.groupby("win")[["add_to_cart", "checkouts"]].sum()
print((hh.checkouts / hh.add_to_cart).round(3))

print("\n12) Mezza Lane go-live per app (first order date)")
print(o[o.brand == "Mezza Lane"].groupby("platform").business_date.min().to_dict())
print("Saj Street on Keeta:", len(o[(o.brand == "Saj Street") & (o.platform == "Keeta")]), "orders")

print("\n13) Settlements with issues")
st["gap"] = (st.expected_payout - st.paid_amount).round(2)
print(st[st.note.notna()][["platform", "brand", "period_start", "gap", "note"]].to_string(index=False))

print("\n14) Appeals by platform")
c = d[d.compensation_amount > 0]
ap = c.groupby("platform").agg(comp=("compensation_amount", "sum"), rec=("appeal_recovered", "sum"),
                               approved=("appeal_status", lambda s: (s == "Approved").mean()))
ap["recovery_pct"] = (ap.rec / ap.comp * 100).round(1)
print(ap.round(2))

print("\n15) Compensation responsibility & staff deductions")
print(c.responsible_party.value_counts().to_dict(), "| deductions rows:", len(sd), "SAR", round(sd.amount.sum(), 0))
print("comp periods:", sorted(c.compensation_period.unique()))

print("\n16) Event orders:", int(o.is_event_order.sum()), "| avg value", round(o[o.is_event_order].gross_sales.mean(), 0))
print("17) Subscriber share HS / Jahez:",
      round(o[o.platform == "HungerStation"].is_subscriber.mean(), 2), round(o[o.platform == "Jahez"].is_subscriber.mean(), 2))
print("18) Cancel reasons:", o.cancel_reason.value_counts().to_dict())
print("19) Late party:", d.late_party.value_counts().to_dict())
print("20) Shared items lines:", int(it.is_shared_item.sum()), "| app vs store markup",
      round((it.unit_app_price / it.unit_store_price).mean(), 3))
