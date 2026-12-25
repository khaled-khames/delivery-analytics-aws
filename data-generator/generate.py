"""
Synthetic data generator for the Delivery Apps Analytics project.

Creates a small data lake of related tables for a FICTIONAL multi-brand
restaurant group selling through Saudi food-delivery apps:

  dims/brands, dims/branches, dims/platforms, dims/contracts, dims/listings, dims/menu_items
  orders            order header: money, fees, discounts, customer, cancellation, compensation, appeal
  order_items       basket lines (mains, sides, drinks...) with app price and food cost
  funnel_daily      store visits -> menu views -> add to cart -> checkout -> orders
  store_availability scheduled vs offline minutes per store per day
  pos_orders        what the POS recorded (to reconcile against the apps)
  settlements       expected vs actually-paid payouts per app settlement period
  staff_deductions  branch-caused compensations charged to employees

Every planted scenario is listed in config.SCENARIOS and documented in
docs/data-dictionary.md. No real company data is used.

Usage:
    python generate.py --out ../data
"""

from __future__ import annotations

import argparse
import math
from collections import defaultdict
from datetime import date, datetime, timedelta
from pathlib import Path

import numpy as np
import pandas as pd

import config as C

OPEN_HOUR = 11  # stores open at 11:00

# Riyadh hourly demand curve (index = hour 0..23)
HOURLY_BASE = np.array([
    0.035, 0.025, 0.012, 0.005, 0.002, 0.001, 0.002, 0.004,
    0.008, 0.012, 0.018, 0.030, 0.065, 0.080, 0.060, 0.040,
    0.035, 0.045, 0.060, 0.080, 0.105, 0.110, 0.095, 0.071,
])

# Monday=0 .. Sunday=6 ; Thursday night and Friday are the busiest
DOW = {0: 0.92, 1: 0.90, 2: 0.95, 3: 1.18, 4: 1.25, 5: 1.08, 6: 0.94}


# ---------------------------------------------------------------------------
# helpers
# ---------------------------------------------------------------------------

def daterange(a: date, b: date):
    d = a
    while d <= b:
        yield d
        d += timedelta(days=1)


def in_range(d: date, start: date, end: date) -> bool:
    return start <= d <= end


def payday_multiplier(d: date) -> float:
    """Salaries land on the 27th: spending lifts until the 2nd, dips the week before."""
    if d.day >= 27 or d.day <= 2:
        return 1.14
    if 22 <= d.day <= 26:
        return 0.94
    return 1.0


def compensation_period(d: date) -> str:
    """Compensation month runs from the 26th of the previous month to the 25th."""
    if d.day >= 26:
        y, m = (d.year + 1, 1) if d.month == 12 else (d.year, d.month + 1)
    else:
        y, m = d.year, d.month
    return f"{y}-{m:02d}"


def delivery_contribution(platform: C.Platform, contract: C.Contract, region: str, basket: float) -> tuple[float, str]:
    tiers = contract.tiers.get(region) if contract.tiers else None
    if not tiers:
        return contract.flat_delivery_fee, "flat"
    fee, label = tiers[0][1], f"<{tiers[1][0]:.0f}"
    for i, (lb, f) in enumerate(tiers):
        if basket >= lb:
            fee = f
            nxt = tiers[i + 1][0] if i + 1 < len(tiers) else None
            label = f"{lb:.0f}-{nxt:.0f}" if nxt else f"{lb:.0f}+"
    return fee, label


def hourly_profile(close_hour: int) -> np.ndarray:
    """Demand curve restricted to opening hours (open 11:00, close = close_hour, may pass midnight)."""
    mask = np.zeros(24)
    for h in range(OPEN_HOUR, min(close_hour, 24)):
        mask[h] = 1
    for h in range(0, max(close_hour - 24, 0)):
        mask[h] = 1
    p = HOURLY_BASE * mask
    return p / p.sum()


def pick(rng, options):
    names = [o[0] for o in options]
    probs = np.array([o[1] for o in options])
    i = rng.choice(len(options), p=probs / probs.sum())
    return options[i]


# ---------------------------------------------------------------------------
# customers
# ---------------------------------------------------------------------------

class CustomerPool:
    """Per-platform customer base: new customers join, returning ones re-order (heavy-tailed)."""

    def __init__(self, rng):
        self.rng = rng
        self.pools: dict[str, list[str]] = defaultdict(list)
        self.weights: dict[str, list[float]] = defaultdict(list)
        self.subscriber: dict[str, bool] = {}
        self.counter = 0

    def get(self, platform: C.Platform, p_new: float) -> tuple[str, bool, bool]:
        pool = self.pools[platform.name]
        if not pool or self.rng.random() < p_new:
            self.counter += 1
            cid = f"C{self.counter:07d}"
            pool.append(cid)
            self.weights[platform.name].append(self.rng.pareto(1.6) + 1)
            self.subscriber[cid] = (platform.subscription_program is not None
                                    and self.rng.random() < platform.subscriber_share)
            return cid, True, self.subscriber[cid]
        w = np.array(self.weights[platform.name][-6000:])
        idx = self.rng.choice(len(w), p=w / w.sum())
        cid = pool[-6000:][idx]
        return cid, False, self.subscriber[cid]


def p_new_customer(platform: C.Platform, d: date) -> float:
    base = 0.24
    sc = C.SCENARIOS["new_customer_decline"]
    if platform.name == sc["platform"] and d >= sc["start"]:
        span = (C.PERIOD_END - sc["start"]).days
        frac = (d - sc["start"]).days / span
        return base - (base - 0.07) * frac
    return base


# ---------------------------------------------------------------------------
# baskets
# ---------------------------------------------------------------------------

MENU_BY_BRAND: dict[str, list[C.MenuItem]] = defaultdict(list)
for _it in C.MENU:
    MENU_BY_BRAND[_it.brand].append(_it)
SHARED = MENU_BY_BRAND["*"]


def app_price(item: C.MenuItem, platform: str, d: date) -> float:
    if (item.item_id == C.PRICE_CHANGE_ITEM and platform == C.PRICE_CHANGE_PLATFORM
            and d >= C.PRICE_CHANGE_DATE):
        return C.PRICE_CHANGE_NEW_APP_PRICE
    return item.app_price


def build_basket(rng, brand: str, platform: str, d: date, event: bool):
    menu = MENU_BY_BRAND[brand]
    mains = [m for m in menu if m.item_type == "main"]
    sides = [m for m in menu if m.item_type == "side"] + [s for s in SHARED if s.item_type == "side"]
    desserts = [m for m in menu if m.item_type == "dessert"]
    drinks = [s for s in SHARED if s.item_type == "drink"]

    lines: list[tuple[C.MenuItem, int]] = []
    if event:
        for m in rng.choice(mains, size=min(3, len(mains)), replace=False):
            lines.append((m, int(rng.integers(6, 18))))
        lines.append((drinks[0], int(rng.integers(15, 40))))
        return lines

    n_mains = 1 if rng.random() < 0.72 else 2
    for m in rng.choice(mains, size=n_mains, replace=True):
        lines.append((m, 1 if rng.random() < 0.85 else 2))
    if rng.random() < 0.33:
        lines.append((sides[int(rng.integers(len(sides)))], 1))
    # ~28% of customers add a drink — this often pushes the basket into a higher delivery tier
    if rng.random() < 0.28:
        lines.append((drinks[int(rng.choice(len(drinks), p=[0.6, 0.25, 0.15]))], 1))
    if desserts and rng.random() < 0.10:
        lines.append((desserts[0], 1))
    return lines


# ---------------------------------------------------------------------------
# main generation
# ---------------------------------------------------------------------------

def generate(rng: np.random.Generator):
    S = C.SCENARIOS
    customers = CustomerPool(rng)
    total_days = (C.PERIOD_END - C.PERIOD_START).days + 1

    orders, items, funnel, availability, pos, deductions = [], [], [], [], [], []
    order_seq = 0

    for day_idx, d in enumerate(daterange(C.PERIOD_START, C.PERIOD_END)):
        progress = day_idx / (total_days - 1)
        shares = np.array([p.start_share + (p.end_share - p.start_share) * progress for p in C.PLATFORMS])
        shares = shares / shares.sum()

        day_mult = DOW[d.weekday()] * payday_multiplier(d)
        day_mult *= 1.0 + 0.10 * progress + 0.03 * math.sin(progress * 2 * math.pi)
        if d == S["national_day"]["day"]:
            day_mult *= S["national_day"]["uplift"]

        for branch in C.BRANCHES:
            outage = branch.name == S["branch_outage"]["branch"] and d == S["branch_outage"]["day"]
            quality = (branch.name == S["quality_issue"]["branch"]
                       and in_range(d, S["quality_issue"]["start"], S["quality_issue"]["end"]))
            early = branch.name == S["early_closing"]["branch"] and d >= S["early_closing"]["start"]
            close_hour = branch.declared_close_hour - (1 if early else 0)
            hours_p = hourly_profile(close_hour)
            scheduled_min = (branch.declared_close_hour - OPEN_HOUR) * 60

            for brand_name in branch.brands:
                brand = C.BRAND_BY_NAME[brand_name]
                if brand.acquired_on and d < brand.acquired_on:
                    continue

                listed = [i for i, p in enumerate(C.PLATFORMS)
                          if C.LISTINGS[(brand_name, p.name)] and C.LISTINGS[(brand_name, p.name)] <= d]
                if not listed:
                    continue
                # when a brand is missing from an app, only half of that demand moves to other apps
                listed_share = shares[listed].sum()
                brand_lam = brand.base_daily_orders * branch.size_factor * day_mult
                if brand.acquired_on:  # ramp-up after go-live
                    brand_lam *= min(1.0, 0.45 + (d - brand.acquired_on).days / 60)
                if quality:
                    brand_lam *= 0.85

                for pidx in listed:
                    platform = C.PLATFORMS[pidx]
                    contract = platform.contract_on(d)
                    share = shares[pidx] / listed_share * (listed_share + (1 - listed_share) * 0.5)
                    lam = brand_lam * share

                    promo = (brand_name == S["white_friday_promo"]["brand"]
                             and platform.name == S["white_friday_promo"]["platform"]
                             and in_range(d, S["white_friday_promo"]["start"], S["white_friday_promo"]["end"]))
                    if promo:
                        lam *= 2.6
                    checkout_drop = (platform.name == S["checkout_drop"]["platform"]
                                     and in_range(d, S["checkout_drop"]["start"], S["checkout_drop"]["end"]))
                    if checkout_drop:
                        lam *= S["checkout_drop"]["conversion_factor"]

                    # ---------------- availability ----------------
                    offline = 0 if outage else int(rng.integers(0, 15))
                    busy = int(rng.integers(0, 40)) if d.weekday() in (3, 4) else int(rng.integers(0, 12))
                    reasons = []
                    if outage:
                        offline, busy = scheduled_min, 0
                        reasons.append("Branch outage")
                    if early:
                        offline += S["early_closing"]["minutes_early"]
                        reasons.append("Closed before declared hours")
                    if offline and not reasons:
                        reasons.append("Tablet / integration offline")
                    if quality:
                        busy += int(rng.integers(30, 90))
                        reasons.append("Busy mode (kitchen backlog)")
                    availability.append({
                        "business_date": d.isoformat(), "branch": branch.name, "brand": brand_name,
                        "platform": platform.name, "scheduled_minutes": scheduled_min,
                        "offline_minutes": min(offline, scheduled_min), "busy_minutes": min(busy, scheduled_min),
                        "reason": "; ".join(reasons) or None,
                    })
                    if outage:
                        funnel.append(_funnel_row(rng, d, branch.name, brand_name, platform.name, 0, 0, checkout_drop))
                        continue

                    n = rng.poisson(lam)
                    # event / catering orders from specific branches, mostly Thursdays
                    n_events = 0
                    if branch.serves_events and platform.name in ("HungerStation", "Jahez"):
                        p_ev = 0.10 if d.weekday() == 3 else 0.02
                        n_events = int(rng.random() < p_ev)

                    new_count = 0
                    for k in range(n + n_events):
                        event = k >= n
                        order_seq += 1
                        hour = int(rng.choice(24, p=hours_p)) if not event else int(rng.integers(12, 19))
                        created = datetime(d.year, d.month, d.day, hour, int(rng.integers(60)), int(rng.integers(60)))
                        if hour < 4:  # after midnight belongs to the previous business day
                            created += timedelta(days=1)

                        cid, is_new, is_sub = customers.get(platform, p_new_customer(platform, d))
                        new_count += is_new

                        lines = build_basket(rng, brand_name, platform.name, d, event)
                        gross = round(sum(app_price(it, platform.name, d) * q for it, q in lines), 2)
                        has_drink = any(it.item_type == "drink" for it, _ in lines)
                        basket_wo_drink = round(sum(app_price(it, platform.name, d) * q
                                                    for it, q in lines if it.item_type != "drink"), 2)

                        # discounts
                        discount = 0.0
                        if promo:
                            discount = round(min(gross * 0.30, 45.0), 2)
                        elif not event and rng.random() < platform.discount_prob:
                            discount = round(min(gross * float(rng.choice(platform.discount_rates)),
                                                 platform.discount_cap), 2)
                        disc_rest = round(discount * platform.restaurant_discount_share, 2)
                        disc_plat = round(discount - disc_rest, 2)
                        net = round(gross - discount, 2)

                        commission_rate = contract.cloud_brand_commission if brand.is_cloud_brand else contract.commission
                        fee, tier = delivery_contribution(platform, contract, branch.region, gross)
                        if brand_name in contract.inclusive_brands:   # all-in rate already covers delivery
                            commission_rate, fee, tier = contract.inclusive_commission, 0.0, "included"
                        sub_fee = platform.subscriber_restaurant_fee if is_sub else 0.0

                        # cancellation
                        cancel_p = 0.022 + (0.03 if quality else 0.0) + (0.01 if d.weekday() in (3, 4) else 0.0)
                        cancelled = rng.random() < cancel_p
                        cancel_reason = cancel_party = None
                        penalty = 0.0
                        if cancelled:
                            cancel_reason, _, cancel_party = pick(rng, C.CANCEL_REASONS)
                            if quality and rng.random() < 0.5:
                                cancel_reason, cancel_party = "Branch busy / rejected", "Branch"
                            if cancel_party == "Branch":
                                penalty = C.BRANCH_CANCEL_PENALTY

                        # times
                        cat = brand.category
                        prep = max(5.0, rng.normal(21 if cat == "Pizza" else 16, 5) + (8 if quality else 0)
                                   + (25 if event else 0))
                        deliv = max(8.0, rng.normal(27 if branch.region == "Central" else 24, 8))
                        late_party = None
                        if not cancelled and prep + deliv > 60:
                            late_party = "Kitchen" if prep > 28 else "Rider"

                        # compensation
                        comp = 0.0
                        comp_reason = resp = None
                        appeal_status = None
                        recovered = 0.0
                        if not cancelled:
                            cp = 0.034 + (0.12 if quality else 0.0) + (0.025 if late_party else 0.0)
                            if rng.random() < cp:
                                if quality and rng.random() < 0.65:
                                    comp_reason, resp = str(rng.choice(["Food quality", "Missing item"])), "Branch"
                                else:
                                    comp_reason, _, resp = pick(rng, C.COMP_REASONS)
                                frac = float(rng.choice([0.25, 0.5, 1.0], p=[0.45, 0.35, 0.20]))
                                comp = round(net * frac, 2)
                                # appeals: the team disputes most rider / platform cases, few branch ones
                                p_submit = 0.25 if resp == "Branch" else 0.85
                                if rng.random() < p_submit:
                                    p_ok = platform.appeal_approval_rate * (0.5 if resp == "Branch" else 1.2)
                                    approved = rng.random() < min(p_ok, 0.95)
                                    appeal_status = "Approved" if approved else "Rejected"
                                    if approved:
                                        recovered = comp if platform.appeal_recovery == "full" \
                                            else round(comp * (1 - commission_rate), 2)
                                else:
                                    appeal_status = "Not submitted"
                                if resp == "Branch" and appeal_status != "Approved":
                                    deductions.append({
                                        "employee_id": str(rng.choice(C.STAFF[branch.name])),
                                        "branch": branch.name,
                                        "order_id": None,  # filled below
                                        "compensation_period": compensation_period(d),
                                        "reason": comp_reason,
                                        "amount": comp,
                                        "_seq": order_seq,
                                    })

                        # rating
                        rating = None
                        if not cancelled and rng.random() < 0.37:
                            base = 4.45 - (1.0 if quality else 0) - (0.8 if comp > 0 else 0)
                            base -= 0.015 * max(0.0, prep + deliv - 45)
                            rating = int(np.clip(round(rng.normal(base, 0.7)), 1, 5))

                        if cancelled:
                            net_sales = commission = fee_charged = sub_fee_charged = 0.0
                            pay_fee = fixed_fee = other_fee = mkt_fee = fees_vat = 0.0
                            payout = -penalty
                        else:
                            net_sales = net
                            base = net / 1.15 if contract.commission_on_ex_vat else net
                            commission = round(max(base * commission_rate, contract.min_commission), 2)
                            fee_charged, sub_fee_charged = fee, sub_fee
                            pay_fee = round(net * contract.payment_fee_rate, 2)
                            fixed_fee = contract.fixed_fee
                            other_fee = round(net * contract.other_fee_rate, 2)
                            mkt_fee = round(net * contract.marketing_rate, 2)
                            if contract.vat_on_fees == "all":
                                fees_vat = round(0.15 * (commission + fee + pay_fee + fixed_fee + other_fee), 2)
                            elif contract.vat_on_fees == "payment":
                                fees_vat = round(0.15 * pay_fee, 2)
                            else:
                                fees_vat = 0.0
                            payout = round(net - commission - fee - sub_fee - pay_fee - fixed_fee - other_fee
                                           - mkt_fee - fees_vat - comp + recovered, 2)

                        oid = f"ORD-{order_seq:07d}"
                        orders.append({
                            "order_id": oid,
                            "platform_order_no": f"{platform.name[:2].upper()}{rng.integers(10**8, 10**9)}",
                            "created_at": created.isoformat(),
                            "business_date": d.isoformat(),
                            "brand": brand_name,
                            "branch": branch.name,
                            "city": branch.city,
                            "platform": platform.name,
                            "customer_id": cid,
                            "is_new_customer": is_new,
                            "is_subscriber": is_sub,
                            "is_event_order": event,
                            "status": "cancelled" if cancelled else "delivered",
                            "cancel_reason": cancel_reason,
                            "cancel_party": cancel_party,
                            "items_count": int(sum(q for _, q in lines)),
                            "has_drink": has_drink,
                            "basket_without_drinks": basket_wo_drink,
                            "gross_sales": gross,
                            "discount_total": discount,
                            "discount_restaurant_funded": disc_rest,
                            "discount_platform_funded": disc_plat,
                            "net_sales": net_sales,
                            "commission_rate": commission_rate,
                            "commission_amount": commission,
                            "delivery_tier": tier,
                            "delivery_contribution": fee_charged,
                            "subscriber_delivery_fee": sub_fee_charged,
                            "payment_fee": pay_fee,
                            "fixed_fee": fixed_fee,
                            "other_fees": other_fee,
                            "marketing_fee": mkt_fee,
                            "vat_on_fees": fees_vat,
                            "cancellation_penalty": penalty,
                            "compensation_amount": comp,
                            "compensation_reason": comp_reason,
                            "responsible_party": resp,
                            "compensation_period": compensation_period(d) if comp else None,
                            "appeal_status": appeal_status,
                            "appeal_recovered": recovered,
                            "restaurant_payout": payout,
                            "prep_time_min": round(prep, 1),
                            "delivery_time_min": round(deliv, 1),
                            "late_party": late_party,
                            "rating": rating,
                        })
                        for it, q in lines:
                            items.append({
                                "order_id": oid,
                                "business_date": d.isoformat(),
                                "brand": brand_name,
                                "platform": platform.name,
                                "item_id": it.item_id,
                                "item_name": it.name,
                                "item_type": it.item_type,
                                "is_shared_item": it.brand == "*",
                                "quantity": q,
                                "unit_app_price": app_price(it, platform.name, d),
                                "unit_store_price": float(it.store_price),
                                "unit_food_cost": it.food_cost,
                            })

                        # ---------------- POS record ----------------
                        if not cancelled:
                            io = S["integration_outage"]
                            missing = (branch.name == io["branch"] and d == io["day"]
                                       and io["from_hour"] <= hour < io["to_hour"])
                            if not missing and rng.random() > 0.0015:
                                pos_total = round(sum(it.app_price * q for it, q in lines), 2)  # POS never got the price change
                                pos.append({
                                    "pos_ref": f"POS-{order_seq:07d}",
                                    "platform_order_no": orders[-1]["platform_order_no"],
                                    "business_date": d.isoformat(),
                                    "branch": branch.name,
                                    "brand": brand_name,
                                    "platform": platform.name,
                                    "pos_gross_total": pos_total,
                                })

                    funnel.append(_funnel_row(rng, d, branch.name, brand_name, platform.name,
                                              n + n_events, new_count, checkout_drop))

    orders_df = pd.DataFrame(orders)
    seq_to_oid = {int(o[4:]): o for o in orders_df["order_id"]}
    for row in deductions:
        row["order_id"] = seq_to_oid[row.pop("_seq")]

    return {
        "orders": orders_df,
        "order_items": pd.DataFrame(items),
        "funnel_daily": pd.DataFrame(funnel),
        "store_availability": pd.DataFrame(availability),
        "pos_orders": pd.DataFrame(pos),
        "staff_deductions": pd.DataFrame(deductions),
    }


def _funnel_row(rng, d, branch, brand, platform, n_orders, n_new, checkout_drop):
    checkout_to_order = 0.94
    cart_to_checkout = 0.58 * (C.SCENARIOS["checkout_drop"]["conversion_factor"] if checkout_drop else 1.0)
    menu_to_cart = 0.31
    visit_to_menu = 0.56

    def noisy(x, s=0.04):
        return max(0, int(round(x * rng.normal(1, s))))

    checkouts = max(n_orders, noisy(n_orders / checkout_to_order))
    carts = max(checkouts, noisy(checkouts / cart_to_checkout))
    menu = max(carts, noisy(carts / menu_to_cart))
    visits = max(menu, noisy(menu / visit_to_menu))
    return {
        "business_date": d.isoformat(), "branch": branch, "brand": brand, "platform": platform,
        "store_visits": visits, "menu_views": menu, "add_to_cart": carts,
        "checkouts": checkouts, "orders": n_orders, "new_customer_orders": n_new,
    }


# ---------------------------------------------------------------------------
# settlements
# ---------------------------------------------------------------------------

def build_settlements(orders: pd.DataFrame, rng) -> pd.DataFrame:
    S = C.SCENARIOS
    rows = []
    o = orders.copy()
    o["bd"] = pd.to_datetime(o["business_date"]).dt.date
    for p in C.PLATFORMS:
        po = o[o["platform"] == p.name]
        periods = []
        if p.settlement_cycle_days == 30:
            for m in range(C.PERIOD_START.month, C.PERIOD_END.month + 1):
                start = date(C.PERIOD_START.year, m, 1)
                end = (date(start.year, m + 1, 1) - timedelta(days=1)) if m < 12 else date(start.year, 12, 31)
                periods.append((start, end))
        else:
            start = C.PERIOD_START
            while start <= C.PERIOD_END:
                end = min(start + timedelta(days=p.settlement_cycle_days - 1), C.PERIOD_END)
                periods.append((start, end))
                start = end + timedelta(days=1)
        for i, (start, end) in enumerate(periods):
            for brand, bo in po[(po["bd"] >= start) & (po["bd"] <= end)].groupby("brand"):
                expected = round(bo["restaurant_payout"].sum(), 2)
                paid = expected + round(float(rng.normal(0, 0.8)), 2)  # tiny rounding noise
                note = None
                pay_date = end + timedelta(days=p.settlement_lag_days)
                if (p.name == S["settlement_short"]["platform"] and start.month == S["settlement_short"]["period_month"]
                        and brand == "Crust & Co."):
                    paid -= S["settlement_short"]["short_amount"]
                    note = "Unexplained deduction on statement"
                if p.name == S["settlement_late"]["platform"] and start.month == S["settlement_late"]["period_start_month"]:
                    pay_date += timedelta(days=S["settlement_late"]["late_days"])
                    note = (note + "; " if note else "") + "Paid late"
                rows.append({
                    "platform": p.name,
                    "brand": brand,
                    "settlement_id": f"{p.name[:2].upper()}-{start.isoformat()}-{brand[:2].upper()}",
                    "period_start": start.isoformat(),
                    "period_end": end.isoformat(),
                    "expected_payout": expected,
                    "paid_amount": round(paid, 2),
                    "expected_payment_date": (end + timedelta(days=p.settlement_lag_days)).isoformat(),
                    "actual_payment_date": pay_date.isoformat() if pay_date <= date(2027, 1, 31) else None,
                    "note": note,
                })
    return pd.DataFrame(rows)


# ---------------------------------------------------------------------------
# dimensions
# ---------------------------------------------------------------------------

def build_dims() -> dict[str, pd.DataFrame]:
    brands = pd.DataFrame([{
        "brand": b.name, "category": b.category, "is_cloud_brand": b.is_cloud_brand,
        "acquired_on": b.acquired_on.isoformat() if b.acquired_on else None,
    } for b in C.BRANDS])
    branches = pd.DataFrame([{
        "branch": b.name, "city": b.city, "region": b.region, "brands": ", ".join(b.brands),
        "declared_open": f"{OPEN_HOUR:02d}:00", "declared_close": f"{b.declared_close_hour % 24:02d}:00",
        "serves_events": b.serves_events,
    } for b in C.BRANCHES])
    platforms = pd.DataFrame([{
        "platform": p.name, "subscription_program": p.subscription_program,
        "subscriber_restaurant_fee": p.subscriber_restaurant_fee,
        "settlement_cycle_days": p.settlement_cycle_days, "settlement_lag_days": p.settlement_lag_days,
        "appeal_recovery": p.appeal_recovery, "accepts_cloud_brands": p.accepts_cloud_brands,
    } for p in C.PLATFORMS])
    contracts = []

    def terms(c):
        return {"commission_on_ex_vat": c.commission_on_ex_vat, "min_commission": c.min_commission,
                "payment_fee_rate": c.payment_fee_rate, "fixed_fee": c.fixed_fee,
                "other_fee_rate": c.other_fee_rate, "marketing_rate": c.marketing_rate,
                "vat_on_fees": c.vat_on_fees, "inclusive_brands": ", ".join(c.inclusive_brands) or None,
                "inclusive_commission": c.inclusive_commission or None}

    for p in C.PLATFORMS:
        for c in p.contracts:
            if c.tiers:
                for region, tiers in c.tiers.items():
                    contracts.append({
                        "platform": p.name, "valid_from": c.valid_from.isoformat(), "region": region,
                        "commission": c.commission, "cloud_brand_commission": c.cloud_brand_commission,
                        "delivery_model": "tiers",
                        "tiers": "; ".join(f"{lb:.0f}+:{fee:.0f}" for lb, fee in tiers), **terms(c),
                    })
            else:
                contracts.append({
                    "platform": p.name, "valid_from": c.valid_from.isoformat(), "region": "All",
                    "commission": c.commission, "cloud_brand_commission": c.cloud_brand_commission,
                    "delivery_model": "flat", "tiers": f"flat:{c.flat_delivery_fee:.2f}", **terms(c),
                })
    listings = pd.DataFrame([{
        "brand": b, "platform": p, "live_since": d.isoformat() if d else None,
        "status": "Live" if d else ("Refused (cloud brand)" if b == "Saj Street" else "Pending (linking fee dispute)"),
    } for (b, p), d in C.LISTINGS.items()])
    menu = pd.DataFrame([{
        "item_id": m.item_id, "brand": "Shared" if m.brand == "*" else m.brand, "item_name": m.name,
        "item_type": m.item_type, "store_price": m.store_price, "app_price": m.app_price, "food_cost": m.food_cost,
    } for m in C.MENU])
    return {"brands": brands, "branches": branches, "platforms": platforms,
            "contracts": pd.DataFrame(contracts), "listings": listings, "menu_items": menu}


# ---------------------------------------------------------------------------
# output
# ---------------------------------------------------------------------------

PARTITIONED = {"orders", "order_items", "funnel_daily", "store_availability", "pos_orders"}


def write(tables: dict[str, pd.DataFrame], dims: dict[str, pd.DataFrame], out: Path) -> None:
    out.mkdir(parents=True, exist_ok=True)
    for name, df in tables.items():
        if name in PARTITIONED:
            ym = df["business_date"].str[:7]
            for key, part in df.groupby(ym):
                y, m = key.split("-")
                p = out / name / f"year={y}" / f"month={m}"
                p.mkdir(parents=True, exist_ok=True)
                part.to_parquet(p / f"{name}.parquet", index=False)
        else:
            p = out / name
            p.mkdir(parents=True, exist_ok=True)
            df.to_parquet(p / f"{name}.parquet", index=False)
    for name, df in dims.items():
        p = out / "dims" / name
        p.mkdir(parents=True, exist_ok=True)
        df.to_parquet(p / f"{name}.parquet", index=False)
        df.to_csv(p / f"{name}.csv", index=False)
    sample = out / "sample"
    sample.mkdir(exist_ok=True)
    for name in ("orders", "order_items", "funnel_daily", "settlements"):
        tables[name].head(300).to_csv(sample / f"{name}_sample.csv", index=False)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", default="../data")
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()

    rng = np.random.default_rng(args.seed)
    tables = generate(rng)
    tables["settlements"] = build_settlements(tables["orders"], rng)
    dims = build_dims()
    write(tables, dims, Path(args.out))
    for name, df in tables.items():
        print(f"{name:20s} {len(df):>9,} rows")


if __name__ == "__main__":
    main()
