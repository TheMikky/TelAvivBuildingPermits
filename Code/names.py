"""Display names for the Tel Aviv building permits site: English names of the neighborhoods and planning regions,
corrected Hebrew names, and English street names in normal capitals.
The keys are the names exactly as the municipal layers write them."""

# Neighborhoods of map layer 511. The English names are transliterations made for this site.
NEIGHBORHOOD_EN = {
    'גלילות': 'Glilot', 'רמת-אביב': 'Ramat Aviv', 'אוניברסיטת ת"א': 'Tel Aviv University', 'מרכז הירידים': 'Exhibition Grounds',
    'פארק הירקון': 'Yarkon Park', 'תל ברוך צפון': 'Tel Baruch North', 'תל ברוך': 'Tel Baruch', 'מעוז אביב': 'Maoz Aviv',
    "'נאות אפקה ב": 'Neot Afeka B', "'נאות אפקה א": 'Neot Afeka A', 'הדר-יוסף': 'Hadar Yosef', 'צוקי אביב': 'Tzukei Aviv',
    'קרית שאול': 'Kiryat Shaul', 'המשתלה': 'HaMishtala', 'גני צהלה, רמות צהלה': 'Ganei Tzahala, Ramot Tzahala', 'צהלה': 'Tzahala',
    'נוה שרת': 'Neve Sharett', 'רביבים': 'Revivim', 'נוה דן': 'Neve Dan', 'רמת החייל': 'Ramat HaHayal', 'עתידים': 'Atidim',
    'נמל תל-אביב': 'Tel Aviv Port', 'אזור שדה דב': 'Sde Dov area', 'הצפון הישן - החלק הצפוני': 'Old North, northern part',
    'הצפון הישן-החלק הדרומי': 'Old North, southern part', 'בבלי': 'Bavli', 'הצפון החדש - החלק הצפוני': 'New North, northern part',
    'הצפון החדש-סביבת ככר המדינה': 'New North, around Kikar HaMedina', 'הצפון החדש-החלק הדרומי': 'New North, southern part',
    'צמרות איילון': 'Tzamarot Ayalon', 'לב תל-אביב': 'Lev Tel Aviv', 'כרם התימנים': 'Kerem HaTeimanim', 'נוה צדק': 'Neve Tzedek',
    'נופי ים': 'Nofei Yam', 'גני שרונה': 'Ganei Sarona', 'מונטיפיורי': 'Montefiore', 'צפון יפו': 'North Jaffa',
    'גבעת הרצל, אזור המלאכה-יפו': 'Givat Herzl, Jaffa workshop area', 'יפו העתיקה,נמל יפו': 'Old Jaffa, Jaffa Port',
    "עג'מי וגבעת עליה": 'Ajami and Givat Aliya', 'צהלון ושיכוני חסכון': 'Tzahalon and Shikunei Hisachon',
    "יפו ג' ונוה גולן": 'Jaffa C and Neve Golan', 'מכללת יפו תל אביב ודקר': 'Tel Aviv-Jaffa College and Dakar',
    "(יפו ד' (גבעת התמרים": 'Jaffa D (Givat HaTmarim)', "'תכנית ל": 'Tochnit L', 'נוה עופר': 'Neve Ofer',
    'אזור תעסוקה-צומת חולון': 'Holon Junction employment area', 'פלורנטין': 'Florentin', 'נוה שאנן': "Neve Sha'anan", 'שפירא': 'Shapira',
    'פארק החורשות': 'HaHorshot Park', 'קרית שלום': 'Kiryat Shalom', 'נחלת יצחק': 'Nahalat Yitzhak',
    'ביצרון ורמת ישראל': 'Bitzaron and Ramat Yisrael', 'תל-חיים': 'Tel Haim', 'רמת הטייסים': 'Ramat HaTayasim', 'אורות': 'Orot',
    'יד אליהו': 'Yad Eliyahu', 'התקוה': 'HaTikva', 'עזרא והארגזים': 'Ezra and HaArgazim', 'לבנה,ידידיה': 'Livne, Yedidya',
    'פארק דרום': 'South Park', 'כפיר': 'Kfir', 'נוה ברבור, כפר שלם מערב': 'Neve Barbur, Kfar Shalem West',
    'נוה אליעזר וכפר שלם מזרח': 'Neve Eliezer and Kfar Shalem East', "'רמת אביב ג": 'Ramat Aviv Gimel', 'נוה חן': 'Neve Hen',
    'ניר אביב': 'Nir Aviv', 'אפקה': 'Afeka', 'כוכב הצפון': 'Kochav HaTzafon', 'נוה אביבים וסביבתה': 'Neve Avivim and surroundings',
}
# The layer writes these four names with the punctuation at the wrong end. The Hebrew pages show the corrected name.
NEIGHBORHOOD_HE = {"'נאות אפקה ב": "נאות אפקה ב'", "'נאות אפקה א": "נאות אפקה א'", "'תכנית ל": "תכנית ל'", "'רמת אביב ג": "רמת אביב ג'",
                   "(יפו ד' (גבעת התמרים": "יפו ד' (גבעת התמרים)"}
# Planning regions (Shem_mirhav of the permit table).
REGION_EN = {'מרחב צפון מערב': 'North-West', 'מרחב צפון מזרח': 'North-East', 'מרחב מרכז מערב': 'Centre-West', 'מרחב מרכז מזרח': 'Centre-East',
             'מרחב דרום מערב': 'South-West', 'מרחב דרום מזרח': 'South-East', 'לב יפו': 'Central Jaffa', 'דרום יפו': 'South Jaffa'}


def street_en(name):
    """The municipal English street name in normal capitals. The address layer writes most names in capital letters
    ("KEHILAT KISHENOV"). A name that already has small letters is kept. An empty name gives None."""
    name = ' '.join(name.split())
    if not name:
        return None
    if name != name.upper():
        return name
    return ''.join(c.upper() if i == 0 or name[i - 1] in ' -("' else c.lower() for i, c in enumerate(name))
