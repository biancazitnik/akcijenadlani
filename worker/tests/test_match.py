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
