from akcije.match import norm_key, is_private_label

def test_norm_key_units_and_accents():
    assert norm_key("Ljubljanske mlekarne", "Alpsko MLEKO 3,5 %", 1000, "ml") == norm_key("ljubljanske mlekarne", "alpsko mleko 3,5%", 1, "l")

def test_norm_key_differs_by_qty():
    assert norm_key(None, "Piščančja bedra", 1, "kg") != norm_key(None, "Piščančja bedra", 1.4, "kg")

def test_private_label():
    assert is_private_label("Pilos", "Lidl", ["Pilos", "Milbona"])
    assert is_private_label("SPAR Natur pur", "Spar", [])          # znamka z imenom trgovca
    assert is_private_label("Tuš", "Tuš", None)
    assert not is_private_label("Barcaffe", "Lidl", ["Pilos"])
    assert not is_private_label(None, "Lidl", ["Pilos"])
    assert is_private_label("Land", "Eurospin", [], ai_flag=True)   # oznaka modela


def test_export_calc_matches_web():
    from akcije.izvoz import calc
    c = calc({"promo_price": 0.89, "regular_price": 1.19, "regular_price_reliable": True, "quantity": 1, "unit": "l", "pack_count": 1})
    assert (c["discountPct"], c["savings"], c["unitPrice"], c["unitLabel"]) == (25, 0.3, 0.89, "l")
    c = calc({"promo_price": 1.5, "multi_buy_pay": 2, "multi_buy_get": 3, "quantity": 1.5, "unit": "l", "pack_count": 1})
    assert (c["discountPct"], c["discountSource"], c["savings"], c["unitPrice"]) == (33, "multibuy", 1.5, 0.67)
