from akcije.match import norm_key

def test_norm_key_units_and_accents():
    assert norm_key("Ljubljanske mlekarne", "Alpsko MLEKO 3,5 %", 1000, "ml") == norm_key("ljubljanske mlekarne", "alpsko mleko 3,5%", 1, "l")

def test_norm_key_differs_by_qty():
    assert norm_key(None, "Piščančja bedra", 1, "kg") != norm_key(None, "Piščančja bedra", 1.4, "kg")
