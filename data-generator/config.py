"""
Business model of the FICTIONAL restaurant group used by the generator.

Everything here is invented for demonstration, but the mechanics mirror how
food-delivery operations really work in Saudi Arabia: basket-value delivery
tiers, subscriber programs, cloud (shadow) brands, contract renewals,
compensation cycles running 25th-to-25th, appeals, and settlement cycles.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date

PERIOD_START = date(2026, 6, 1)
PERIOD_END = date(2026, 11, 30)

# ---------------------------------------------------------------------------
# Brands
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class Brand:
    name: str
    category: str
    is_cloud_brand: bool          # shadow brand cooked inside another brand's kitchen
    base_daily_orders: float      # per branch, before seasonality
    acquired_on: date | None = None


BRANDS = [
    Brand("Crust & Co.", "Pizza", False, 46),
    Brand("Smash House", "Burgers", False, 38),
    Brand("Saj Street", "Shawarma & Saj", True, 50),
    # acquired mid-period, onboarded on the apps one by one
    Brand("Mezza Lane", "Levantine", False, 34, acquired_on=date(2026, 10, 1)),
]
BRAND_BY_NAME = {b.name: b for b in BRANDS}

# ---------------------------------------------------------------------------
# Branches (shared kitchens)
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class Branch:
    name: str
    city: str
    region: str                   # delivery tiers differ by region
    brands: tuple[str, ...]
    size_factor: float
    declared_close_hour: int      # hour the store should go offline (24 = midnight)
    serves_events: bool = False


BRANCHES = [
    Branch("Olaya", "Riyadh", "Central", ("Crust & Co.", "Smash House", "Saj Street"), 1.25, 26, True),
    Branch("Malqa", "Riyadh", "Central", ("Crust & Co.", "Smash House"), 1.10, 25),
    Branch("Narjis", "Riyadh", "Central", ("Crust & Co.", "Saj Street"), 1.00, 25),
    Branch("Rawdah", "Riyadh", "Central", ("Smash House", "Saj Street"), 0.85, 25),
    Branch("Aziziyah", "Riyadh", "Central", ("Crust & Co.", "Smash House", "Saj Street"), 0.90, 26, True),
    Branch("Khobar", "Khobar", "Eastern", ("Crust & Co.", "Smash House"), 0.80, 25),
    # the acquired brand's own kitchen
    Branch("Sulaimaniyah", "Riyadh", "Central", ("Mezza Lane",), 1.00, 25),
]
BRANCH_BY_NAME = {b.name: b for b in BRANCHES}

# ---------------------------------------------------------------------------
# Platforms & contracts
# ---------------------------------------------------------------------------

# Restaurant delivery contribution by basket value (SAR), per region.
# (lower_bound_inclusive, fee). Orders below the first bound pay the first fee.
TIERS_STANDARD = [(0, 7.0), (30, 9.0), (45, 11.0), (60, 13.0), (75, 15.0)]
TIERS_EASTERN = [(0, 5.0), (30, 9.0), (45, 11.0), (60, 13.0), (75, 15.0)]
# HungerStation: basket tiers (VAT included); subscribers' free delivery adds a fixed amount on top
TIERS_HS = [(0, 7.0), (35, 8.0), (45, 9.0), (60, 10.0), (75, 11.0)]


@dataclass(frozen=True)
class Contract:
    valid_from: date
    commission: float                    # % of sales after discount
    cloud_brand_commission: float        # some apps charge shadow brands differently
    tiers: dict[str, list[tuple[float, float]]]  # region -> tiers ; empty -> flat fee
    flat_delivery_fee: float = 0.0
    commission_on_ex_vat: bool = False   # commission charged on the price before 15% VAT
    min_commission: float = 0.0          # per-order minimum commission (SAR)
    payment_fee_rate: float = 0.0        # online payment / bank fee, % of sales after discount
    fixed_fee: float = 0.0               # fixed service fee per order (SAR)
    other_fee_rate: float = 0.0          # operational fees and order adjustments, % of sales
    marketing_rate: float = 0.0          # ads and sponsored placement, % of sales
    vat_on_fees: str = "none"            # "none", "payment" or "all": 15% VAT added on the app's fees
    inclusive_brands: tuple[str, ...] = ()  # brands on an all-in rate that already covers delivery
    inclusive_commission: float = 0.0


@dataclass(frozen=True)
class Platform:
    name: str
    start_share: float
    end_share: float
    discount_prob: float
    restaurant_discount_share: float
    subscription_program: str | None     # e.g. "H+" style membership
    subscriber_share: float              # share of orders placed by subscribers
    subscriber_restaurant_fee: float     # restaurant's part of free delivery for subscribers
    settlement_cycle_days: int           # 7 weekly, 14 bi-weekly, 30 monthly
    settlement_lag_days: int             # days after period end the money arrives
    appeal_approval_rate: float
    appeal_recovery: str                 # "full" or "net_of_commission"
    accepts_cloud_brands: bool
    contracts: list[Contract] = field(default_factory=list)
    discount_rates: tuple[float, ...] = (0.10, 0.15, 0.20, 0.25)
    discount_cap: float = 40.0

    def contract_on(self, d: date) -> Contract:
        current = self.contracts[0]
        for c in self.contracts:
            if c.valid_from <= d:
                current = c
        return current


def _shift(tiers, add):
    return [(lb, fee + add) for lb, fee in tiers]


PLATFORMS = [
    Platform(
        "HungerStation", 0.34, 0.28, 0.60, 0.85, "Plus", 0.45, 3.5, 7, 4, 0.40, "net_of_commission", True,
        [Contract(date(2026, 1, 1), 0.22, 0.19, {"Central": TIERS_HS, "Eastern": TIERS_HS},
                  commission_on_ex_vat=True, payment_fee_rate=0.025, other_fee_rate=0.03,
                  marketing_rate=0.065)],
        discount_rates=(0.20, 0.25, 0.30), discount_cap=45.0,
    ),
    Platform(
        # contract renewed on 1 Nov: lower commission, but every delivery tier +1 SAR (+3 in the Eastern region)
        "Keeta", 0.18, 0.30, 0.85, 1.0, None, 0.0, 0.0, 7, 3, 0.55, "full", False,
        [
            Contract(date(2026, 1, 1), 0.21, 0.21, {"Central": TIERS_STANDARD, "Eastern": TIERS_EASTERN},
                     min_commission=5.0, payment_fee_rate=0.0275, marketing_rate=0.003),
            Contract(date(2026, 11, 1), 0.19, 0.19,
                     {"Central": _shift(TIERS_STANDARD, 1.0), "Eastern": _shift(TIERS_EASTERN, 3.0)},
                     min_commission=5.0, payment_fee_rate=0.0275, marketing_rate=0.003),
        ],
        discount_rates=(0.25, 0.30, 0.35), discount_cap=50.0,
    ),
    Platform(
        # two deals on the same app: the pizza brand pays an all-in 27% that covers delivery,
        # the other brands pay 17% plus 12 SAR delivery per order
        "Jahez", 0.25, 0.21, 0.15, 0.5, "Jahez Plus", 0.25, 0.0, 14, 5, 0.30, "net_of_commission", True,
        [Contract(date(2026, 1, 1), 0.17, 0.17, {}, flat_delivery_fee=12.0, payment_fee_rate=0.02,
                  vat_on_fees="payment", inclusive_brands=("Crust & Co.",), inclusive_commission=0.27)],
        discount_rates=(0.10, 0.15),
    ),
    Platform(
        "Ninja", 0.08, 0.10, 0.15, 0.5, None, 0.0, 0.0, 30, 10, 0.50, "full", True,
        [Contract(date(2026, 1, 1), 0.15, 0.15, {}, commission_on_ex_vat=True, fixed_fee=7.5,
                  payment_fee_rate=0.025, vat_on_fees="all")],
        discount_rates=(0.10, 0.15),
    ),
    Platform(
        "The Chefz", 0.15, 0.11, 0.15, 0.5, None, 0.0, 0.0, 30, 12, 0.25, "net_of_commission", True,
        [Contract(date(2026, 1, 1), 0.12, 0.12, {}, flat_delivery_fee=7.0, payment_fee_rate=0.025)],
        discount_rates=(0.10, 0.15),
    ),
]
PLATFORM_BY_NAME = {p.name: p for p in PLATFORMS}

# Go-live date of each brand on each app (None = never listed during the period).
# Mezza Lane is onboarded app by app after the acquisition; The Chefz is stuck
# on a linking-fee dispute. Saj Street (a cloud brand) is refused by Keeta.
LISTINGS: dict[tuple[str, str], date | None] = {}
for _b in BRANDS:
    for _p in PLATFORMS:
        LISTINGS[(_b.name, _p.name)] = date(2025, 1, 1)
LISTINGS[("Saj Street", "Keeta")] = None
LISTINGS.update({
    ("Mezza Lane", "Ninja"): date(2026, 10, 5),
    ("Mezza Lane", "Keeta"): date(2026, 10, 12),
    ("Mezza Lane", "HungerStation"): date(2026, 10, 20),
    ("Mezza Lane", "Jahez"): date(2026, 11, 3),
    ("Mezza Lane", "The Chefz"): None,
})

# ---------------------------------------------------------------------------
# Menu (app prices are ~15% above in-store prices)
# ---------------------------------------------------------------------------

APP_MARKUP = 1.15


@dataclass(frozen=True)
class MenuItem:
    item_id: str
    brand: str            # "*" = shared item sold under several brands
    name: str
    item_type: str        # main / side / drink / dessert
    store_price: float
    food_cost: float

    @property
    def app_price(self) -> float:
        # app prices end in .00 like real menus
        return float(round(self.store_price * APP_MARKUP))


MENU = [
    # Crust & Co. (pizza)
    MenuItem("CC-M01", "Crust & Co.", "Margherita (M)", "main", 29, 8.5),
    MenuItem("CC-M02", "Crust & Co.", "Pepperoni (M)", "main", 34, 10.0),
    MenuItem("CC-M03", "Crust & Co.", "Chicken Ranch (L)", "main", 49, 14.5),
    MenuItem("CC-M04", "Crust & Co.", "Meat Lovers (L)", "main", 55, 17.0),
    MenuItem("CC-M05", "Crust & Co.", "Family Box", "main", 95, 30.0),
    MenuItem("CC-S01", "Crust & Co.", "Garlic Bread", "side", 12, 2.5),
    MenuItem("CC-D01", "Crust & Co.", "Chocolate Lava", "dessert", 14, 4.0),
    # Smash House (burgers)
    MenuItem("SH-M01", "Smash House", "Classic Smash", "main", 26, 8.0),
    MenuItem("SH-M02", "Smash House", "Double Smash", "main", 34, 11.5),
    MenuItem("SH-M03", "Smash House", "Chicken Crunch", "main", 27, 8.0),
    MenuItem("SH-M04", "Smash House", "Smash Combo", "main", 39, 12.5),
    MenuItem("SH-S01", "Smash House", "Loaded Fries", "side", 15, 3.5),
    # Saj Street (shawarma & saj)
    MenuItem("SS-M01", "Saj Street", "Chicken Shawarma", "main", 14, 4.2),
    MenuItem("SS-M02", "Saj Street", "Meat Shawarma", "main", 17, 5.8),
    MenuItem("SS-M03", "Saj Street", "Shawarma Platter", "main", 32, 10.5),
    MenuItem("SS-M04", "Saj Street", "Cheese Saj", "main", 11, 3.0),
    MenuItem("SS-S01", "Saj Street", "Hummus", "side", 10, 2.0),
    # Mezza Lane (levantine, acquired)
    MenuItem("ML-M01", "Mezza Lane", "Mixed Grill", "main", 58, 19.0),
    MenuItem("ML-M02", "Mezza Lane", "Shish Tawook", "main", 36, 11.0),
    MenuItem("ML-M03", "Mezza Lane", "Mezza Box", "main", 44, 13.0),
    MenuItem("ML-S01", "Mezza Lane", "Fattoush", "side", 16, 3.5),
    # Shared items (same product sold under several brands in a shared kitchen)
    MenuItem("SH-X01", "*", "Soft Drink", "drink", 5, 1.2),
    MenuItem("SH-X02", "*", "Fresh Juice", "drink", 12, 3.5),
    MenuItem("SH-X03", "*", "Water", "drink", 2, 0.4),
    MenuItem("SH-X04", "*", "Coleslaw", "side", 7, 1.5),
]

# Price change made on HungerStation for this item on 15 Aug that was NEVER
# applied in the POS -> POS and platform amounts stop matching.
PRICE_CHANGE_ITEM = "CC-M03"
PRICE_CHANGE_PLATFORM = "HungerStation"
PRICE_CHANGE_DATE = date(2026, 8, 15)
PRICE_CHANGE_NEW_APP_PRICE = 62.0

# ---------------------------------------------------------------------------
# Planted scenarios (the analytics layer should discover all of these)
# ---------------------------------------------------------------------------

SCENARIOS = {
    "quality_issue": {"branch": "Rawdah", "start": date(2026, 10, 5), "end": date(2026, 10, 19)},
    "white_friday_promo": {"brand": "Smash House", "platform": "Keeta",
                           "start": date(2026, 11, 19), "end": date(2026, 11, 22)},
    "branch_outage": {"branch": "Narjis", "day": date(2026, 9, 14)},
    "national_day": {"day": date(2026, 9, 23), "uplift": 1.45},
    "integration_outage": {"branch": "Aziziyah", "day": date(2026, 10, 27),
                           "from_hour": 18, "to_hour": 23},
    "early_closing": {"branch": "Malqa", "start": date(2026, 10, 1), "minutes_early": 60},
    "new_customer_decline": {"platform": "Jahez", "start": date(2026, 8, 1)},
    "checkout_drop": {"platform": "HungerStation", "start": date(2026, 11, 2),
                      "end": date(2026, 11, 15), "conversion_factor": 0.78},
    "settlement_short": {"platform": "The Chefz", "period_month": 10, "short_amount": 2350.0},
    "settlement_late": {"platform": "Jahez", "period_start_month": 10, "late_days": 12},
}

COMP_REASONS = [
    ("Missing item", 0.36, "Branch"),
    ("Wrong order", 0.17, "Branch"),
    ("Food quality", 0.14, "Branch"),
    ("Late delivery", 0.21, "Rider"),
    ("Spilled / damaged", 0.08, "Rider"),
    ("Customer claim (no fault found)", 0.04, "Platform"),
]

CANCEL_REASONS = [
    ("Customer cancelled", 0.42, "Customer"),
    ("Item unavailable", 0.22, "Branch"),
    ("Branch busy / rejected", 0.16, "Branch"),
    ("No rider assigned", 0.14, "Rider"),
    ("Payment failed", 0.06, "Platform"),
]

# Penalty an app charges the restaurant when the branch causes a cancellation
BRANCH_CANCEL_PENALTY = 5.0

# Employees per branch (for staff deductions on branch-caused compensations)
STAFF = {
    b.name: [f"{b.name[:3].upper()}-EMP{i:02d}" for i in range(1, 7)] for b in BRANCHES
}
