"""Which land suits a site, from what its homepage says. Plain word lists, English and Polish, no AI service."""
import re
import zlib
from html.parser import HTMLParser

# Beginnings of words, so "restaur" also finds "restaurants" and "restauracja". "=" in front asks for the whole word.
WORDS = {
    "castle": "portfolio freelanc consult agency agencj =resume =cv hire about-me o-mnie",
    "harbour": "=ship =ships shipping launch startup directory katalog travel podróż cruise boat logistic listing submit",
    "market": "shop store =buy cart checkout price pricing deal sale discount sklep koszyk =ceny =cena promocj zakupy ecommerce marketplace",
    "forge": "software plugin developer devtool =tool =tools =api =sdk github code coding toolkit wtyczk narzędzi programowan open-source =saas",
    "windmills": "speed =fast faster performance hosting server cloud cache caching optimiz szybk serwer energy energi solar",
    "tower": "security secure monitor uptime alert =audit protect alarm bezpiecze ochron insurance ubezpiecz",
    "library": "blog article news magazine =docs documentation learn course tutorial wiki guide encyclopedia book artykuł wiedz kurs książk poradnik",
    "volcano": "music metal band song album film movie video stream podcast radio muzyk zespół horror",
    "farm": "family child children =kids parent animal =pet =pets dog garden farm nature rodzin dziec zwierz ogród geny genetic pregnan ciąż kennel breed hodowl",
    "arena": "=game =games gaming gamer sport fitness gym tournament match player bike bicycle cycling rower =gra =gry gracz turniej siłown",
    "observatory": "data analytic statistic research science index search scrape crawler dataset ranking explor =dane badani nauk wyszukiw",
    "granary": "storage backup archive database warehouse inventory catalog magazyn archiwum",
    "wreck": "broken =suck =sucks fail error-check roast abandoned",
    "hall": "community forum =club association team event meetup volunteer church charity together społeczno stowarzysz wydarzeni parafi fundacj",
    "throne": "leaderboard king queen kingdom crown throne election government król tron urząd gmina",
    "inn": "restaurant restaur hotel =menu recipe food coffee =cafe pizza pizzeri crepe pancake bakery kitchen =bar =pub przepis kuchni kawiarn naleśnik nocleg jedzeni catering gastronom",
    "pavilion": "gallery photo portrait paint =art =arts artist design illustrat wedding galeri portret malar obraz sztuk ślub fotograf",
    "alchemist": "=ai =llm machine-learning laboratory =lab =labs chemi pharma health medic clinic doctor sztuczn laborator lekarz zdrow aptek",
}
MATCH = {land: [re.compile(r"(?<!\w)" + re.escape(w.lstrip("=")).replace(r"\-", r"[\s-]?") + (r"(?!\w)" if w[0] == "=" else r"\w*")) for w in words.split()] for land, words in WORDS.items()}
PLAIN = ("tower", "farm", "hall", "granary")  # for a site that says nothing clear
PARKED = re.compile(r"domain (?:is|may be) for sale|buy this domain|this domain is parked|domena (?:jest )?na sprzedaż|website is parked|parked free")
ENOUGH = 2  # one clear mention in the title, a heading or the description


class Page(HTMLParser):
    """The words a visitor sees, sorted by how much they say about the site."""
    WEIGHTY = {"title": "title", "h1": "head", "h2": "head"}
    SILENT = {"script", "style", "noscript", "svg", "template"}

    def __init__(self):
        super().__init__()
        self.text, self.where, self.silent = {"title": [], "about": [], "head": [], "body": []}, "body", 0

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "meta" and (a.get("name") or a.get("property") or "").lower() in ("description", "og:description", "keywords"):
            self.text["about"].append(a.get("content") or "")
        self.silent += tag in self.SILENT
        self.where = self.WEIGHTY.get(tag, self.where)

    def handle_endtag(self, tag):
        self.silent = max(0, self.silent - (tag in self.SILENT))
        if tag in self.WEIGHTY:
            self.where = "body"

    def handle_data(self, data):
        if not self.silent:
            self.text[self.where].append(data)


def choose(domain, html, redirects=False):
    """(land, the words that decided). No words means it was only picked by name, so it may be tried again."""
    if redirects:
        return "stones", ["→"]  # the stone circle is a portal
    page = Page()
    page.feed(html or "")
    text = {k: " ".join(v).lower() for k, v in page.text.items()}
    if PARKED.search(text["title"] + " " + text["body"][:3000]):
        return "wreck", ["parked"]
    name = re.sub(r"[-.]", " ", domain.rsplit(".", 1)[0])
    scores = {}
    for land, words in MATCH.items():
        found = {}
        for pattern in words:
            points = 4 * bool(pattern.search(name)) + 3 * bool(pattern.search(text["title"])) + 2 * bool(pattern.search(text["about"])) + 2 * bool(pattern.search(text["head"])) + min(3, len(pattern.findall(text["body"]))) / 3
            if points:
                seen = next(m for part in (text["title"], text["head"], text["about"], text["body"], name) if (m := pattern.search(part)))
                found[seen.group()] = max(points, found.get(seen.group(), 0))
        scores[land] = (sum(found.values()), sorted(found, key=found.get, reverse=True)[:3])
    best = max(scores, key=lambda land: scores[land][0])
    if scores[best][0] >= ENOUGH:
        return best, scores[best][1]
    return PLAIN[zlib.crc32(domain.encode()) % len(PLAIN)], []
