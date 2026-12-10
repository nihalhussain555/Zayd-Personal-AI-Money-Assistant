from decimal import Decimal, ROUND_HALF_UP, InvalidOperation


def to_minor_units(amount: int | float | str | Decimal) -> int:
    """Convert a rupee amount into integer paise using exact Decimal arithmetic."""
    try:
        dec = Decimal(str(amount).strip())
    except (InvalidOperation, ValueError) as exc:
        raise ValueError("Invalid monetary amount") from exc

    if not dec.is_finite():
        raise ValueError("Monetary amount must be finite")

    paise = (dec * Decimal("100")).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
    return int(paise)


def minor_to_decimal_str(amount_minor: int) -> str:
    """Convert integer paise to an exact 2-decimal string without float drift."""
    sign = "-" if amount_minor < 0 else ""
    abs_val = abs(int(amount_minor))
    rupees = abs_val // 100
    paise = abs_val % 100
    return f"{sign}{rupees}.{paise:02d}"


def format_inr(amount_minor: int) -> str:
    """Format integer paise in Indian numbering format with INR symbol."""
    sign = "-" if amount_minor < 0 else ""
    abs_val = abs(int(amount_minor))
    rupees = abs_val // 100
    paise = abs_val % 100

    s = str(rupees)
    if len(s) > 3:
        last_three = s[-3:]
        rest = s[:-3]
        groups = []
        while len(rest) > 2:
            groups.insert(0, rest[-2:])
            rest = rest[:-2]
        if rest:
            groups.insert(0, rest)
        formatted_rupees = ",".join(groups) + "," + last_three
    else:
        formatted_rupees = s

    if paise == 0:
        return f"{sign}₹{formatted_rupees}"
    return f"{sign}₹{formatted_rupees}.{paise:02d}"


def calculate_savings_rate(net_savings_minor: int, total_income_minor: int) -> float:
    """Calculate savings rate percentage with Decimal precision."""
    if total_income_minor <= 0:
        return 0.0
    rate = (Decimal(net_savings_minor) / Decimal(total_income_minor)) * Decimal("100")
    return float(rate.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))
