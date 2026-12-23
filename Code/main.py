"""Load the Tel Aviv building permit data once and write every page of the site to the Figures folder, in English
and in Hebrew. Run download.py first. Page names as arguments write only those pages: python main.py permit_map"""
import sys

import base
import pages

d = base.load_all()
names = sys.argv[1:] or pages.PAGES
pages.write_site(pages.site_data(d), pages.outline_data(d), names)

t, c = d['permits'], d['counts']
homes = t[t.units > 0]
print(f'Data to {c["data_date"]:%Y-%m-%d}. Approved permits from {base.FIRST_YEAR}: {len(t):,}, of them with homes: {len(homes):,}, homes: {homes.units.sum():,}')
print(f'Table rows: {c["rows"]:,} for {c["requests"]:,} requests. Without a type row: {c["no_type"]}. Negative homes: {c["negative"]} permits, {c["negative_homes"]} homes')
print(f'Not on the map: {c["not_placed"]} permits with {c["not_placed_homes"]} homes. Placed by outline: {c["by_outline"]}. Homes that repeat at one address: {c["repeated_homes"]:,}')
print(homes.groupby('kind').units.agg(['size', 'sum']).to_string())
print(homes.groupby(homes.permit.dt.year).units.sum().to_string())
