"""Points a domain registered at IONOS to GitHub Pages, through the IONOS DNS API.

Usage (PowerShell):
  $env:IONOS_API_KEY = Read-Host -MaskInput 'IONOS key (prefix.secret)'
  python scripts/ionos_dns.py                      # dry run: shows what would change
  python scripts/ionos_dns.py --apply              # applies the changes
  python scripts/ionos_dns.py --apply --challenge <value>   # also adds GitHub's domain verification TXT

The key is read from the IONOS_API_KEY environment variable and never printed.
--challenge falls back to the GITHUB_PAGES_CHALLENGE environment variable.
API reference: https://developer.hosting.ionos.com/docs/dns (base https://api.hosting.ionos.com/dns/v1).
Standard library only.
"""
import argparse, json, os, sys, urllib.error, urllib.request

API = 'https://api.hosting.ionos.com/dns/v1'
GH_USER = 'eumarcodev'
PAGES_A = ['185.199.108.153', '185.199.109.153', '185.199.110.153', '185.199.111.153']
PAGES_AAAA = ['2606:50c0:8000::153', '2606:50c0:8001::153', '2606:50c0:8002::153', '2606:50c0:8003::153']
TTL = 3600


def call(method, path, body=None):
    key = os.environ.get('IONOS_API_KEY', '')
    if '.' not in key:
        sys.exit('IONOS_API_KEY is not set (format: publicprefix.secret).')
    req = urllib.request.Request(API + path, method=method,
                                 data=None if body is None else json.dumps(body).encode(),
                                 headers={'X-API-Key': key, 'Accept': 'application/json',
                                          'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            raw = r.read()
            return json.loads(raw) if raw else None
    except urllib.error.HTTPError as e:
        sys.exit(f'{method} {path} failed: HTTP {e.code} {e.read().decode(errors="replace")[:500]}')


def desired(domain, challenge):
    recs = [{'name': domain, 'type': 'A', 'content': ip, 'ttl': TTL, 'disabled': False} for ip in PAGES_A]
    recs += [{'name': domain, 'type': 'AAAA', 'content': ip, 'ttl': TTL, 'disabled': False} for ip in PAGES_AAAA]
    recs.append({'name': f'www.{domain}', 'type': 'CNAME', 'content': f'{GH_USER}.github.io', 'ttl': TTL,
                 'disabled': False})
    if challenge:
        recs.append({'name': f'_github-pages-challenge-{GH_USER}.{domain}', 'type': 'TXT',
                     'content': challenge, 'ttl': TTL, 'disabled': False})
    return recs


def show(title, recs):
    print(title)
    for r in sorted(recs, key=lambda r: (r['name'], r['type'], r['content'])):
        print(f"  {r['name']:<48} {r['type']:<6} {r['content']}")
    if not recs:
        print('  (none)')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--domain', default='lowlatencygarage.dev')
    ap.add_argument('--challenge', default=os.environ.get('GITHUB_PAGES_CHALLENGE') or None, help="value of GitHub's _github-pages-challenge TXT record")
    ap.add_argument('--apply', action='store_true', help='change the zone (default: dry run)')
    a = ap.parse_args()
    domain = a.domain.lower().rstrip('.')

    zones = call('GET', '/zones') or []
    zone = next((z for z in zones if z.get('name') == domain), None)
    if not zone:
        sys.exit(f'zone {domain} not found in this IONOS account; zones: {[z.get("name") for z in zones]}')
    zid = zone['id']

    records = (call('GET', f'/zones/{zid}') or {}).get('records', [])
    want = desired(domain, a.challenge)
    names = {r['name'] for r in want}
    current = [r for r in records if r['name'] in names]
    # a CNAME cannot live next to other records of the same name: anything on www that is
    # not the CNAME goes away; on the apex, only A and AAAA are replaced (MX, TXT stay)
    www = f'www.{domain}'
    conflicts = [r for r in records if r['name'] == www and r['type'] != 'CNAME']
    replaced = [r for r in current if (r['name'], r['type']) in {(w['name'], w['type']) for w in want}]

    show('Current records that will be replaced:', replaced)
    show('Records on www that will be deleted (they would block the CNAME):', conflicts)
    show('Records after the change:', want)
    if not a.apply:
        print('\nDry run. Run again with --apply to change the zone.')
        return

    for r in conflicts:
        call('DELETE', f'/zones/{zid}/records/{r["id"]}')
    # PATCH replaces every record of the same name and type with the ones sent
    call('PATCH', f'/zones/{zid}', want)
    after = [r for r in (call('GET', f'/zones/{zid}') or {}).get('records', []) if r['name'] in names]
    show('\nApplied. Records now:', after)


if __name__ == '__main__':
    main()
