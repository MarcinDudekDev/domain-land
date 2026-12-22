import re
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))
import lands  # noqa: E402

page = lambda title, text="", about="": f'<html><head><title>{title}</title><meta name="description" content="{about}"><script>var shop="buy cart"</script></head><body><h1>{title}</h1><p>{text}</p></body></html>'


class Lands(unittest.TestCase):
    def test_the_land_follows_the_content(self):
        for domain, html, want in [
            ("a.example", page("Handmade shoes", "Add to cart. Free delivery.", "Online shop with leather shoes"), "market"),
            ("b.example", page("Trattoria Roma", "See our menu", "Italian restaurant and pizzeria"), "inn"),
            ("c.example", page("Sklep z herbatą", "Dodaj do koszyka, dobre ceny"), "market"),
            ("d.example", page("Notes on history", "Read the latest articles", "A blog about old maps"), "library"),
            ("e.example", page("Open source toolkit", "Install from GitHub", "A plugin for developers"), "forge"),
            ("f.example", page("Anna Nowak", "", "Fotograf ślubny, galeria zdjęć"), "pavilion"),
        ]:
            with self.subTest(domain):
                land, why = lands.choose(domain, html)
                self.assertEqual(land, want)
                self.assertTrue(why)

    def test_special_cases(self):
        self.assertEqual(lands.choose("a.example", page("Shop"), redirects=True)[0], "stones")
        self.assertEqual(lands.choose("a.example", page("a.example", "This domain is for sale"))[0], "wreck")
        self.assertEqual(lands.choose("a.example", page("Buy this domain"))[0], "wreck")

    def test_nothing_clear_gives_a_steady_plain_land_without_a_reason(self):
        for html in ("", page("Hello"), "<html><title>x", "<<<>>>", page("Hi", "<script>shop shop shop</script>")):
            land, why = lands.choose("quiet.example", html)
            self.assertIn(land, lands.PLAIN)
            self.assertEqual((land, why), (lands.choose("quiet.example", html)[0], []))

    def test_words_are_not_found_inside_other_words(self):
        self.assertEqual(lands.choose("x.example", page("Maintain captain", "aim said gamete"))[1], [])

    def test_every_land_can_be_drawn(self):
        drawn = re.findall(r"(\w+): \['", (Path(__file__).parent.parent / "src/places.js").read_text())
        self.assertEqual(set(lands.WORDS) | {"stones"}, set(drawn))


if __name__ == "__main__":
    unittest.main()
