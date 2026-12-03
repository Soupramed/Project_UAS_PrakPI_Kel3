"""Record source-published thumbnail URLs for the existing corpus.

Read the same public index pages previously recorded by the project,
honor robots.txt, leave a pause between requests, stop on access denial.
Does not download photo files or add new articles.
"""
import datetime as dt
import json
import re
import time
from pathlib import Path
from urllib.parse import urlparse, urljoin
from urllib.robotparser import RobotFileParser

import requests
from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parent
PROJECT = ROOT.parent
BASE = "https://sport.detik.com"
UA = "StudentResearchBot"
OUT = ROOT / "dist" / "article-images.js"
LOG = ROOT / "source_article_images.json"

def article_id(url):
    match = re.search(r"/d-(\d+)(?:/|$)", urlparse(url).path)
    return match.group(1) if match else None

def confirmed_img(url):
    parsed = urlparse(url)
    return parsed.scheme == "https" and (parsed.hostname or "").endswith(".detik.net.id") and "/community/media/visual/" in parsed.path

corpus = json.loads((PROJECT / "data" / "clean_corpus.json").read_text())
by_article = {article_id(d["url"]): d for d in corpus}
notebook = json.loads((PROJECT / "UAS_Search_Engine_DetikSport.ipynb").read_text())
logs = "\n".join("".join(o.get("text", [])) for o in notebook["cells"][7].get("outputs",[]))
pages = [(dt.date.fromisoformat(day), int(page)) for day, page in re.findall(r"(\d{4}-\d{2}-\d{2}) hal (\d+):", logs)]
assert pages, "No index history in notebook"
images = json.loads(LOG.read_text()) if LOG.exists() else {}
session = requests.Session()
session.headers.update({"User-Agent": UA})
robots = session.get(BASE+"/robots.txt", timeout=20)
robots.raise_for_status()
rp = RobotFileParser()
rp.parse(robots.text.splitlines())
delay = max(3, rp.crawl_delay(UA) or 0)

def get(url):
    if not rp.can_fetch(UA,url):
        print("Not allowed by robots.txt; skipping", url, flush=True)
        return None
    time.sleep(delay)
    try:
        resp = session.get(url, timeout=18)
    except requests.RequestException as exc:
        print("Request unavailable:", str(exc)[:150], flush=True)
        return None
    if resp.status_code in (403,429):
        raise RuntimeError(f"Access restricted ({resp.status_code}); stopping.")
    return resp if resp.ok else None

def save():
    LOG.write_text(json.dumps(images,ensure_ascii=False,indent=2))
    OUT.write_text("window.ARTICLE_IMAGES = "+json.dumps(images,ensure_ascii=False,separators=(",",":"))+";\n")

try:
    for day,page in pages:
        url=f"{BASE}/indeks?page={page}&date={day:%m/%d/%Y}"
        response=get(url)
        if response is None:
            continue
        soup=BeautifulSoup(response.text,"html.parser")
        for anchor in soup.select("a[href]"):
            href=urljoin(BASE,anchor.get("href",""))
            aid=article_id(href)
            if urlparse(href).hostname!="sport.detik.com" or aid not in by_article:
                continue
            for im in anchor.select("img"):
                src=im.get("data-src") or im.get("src") or ""
                if confirmed_img(src):
                    images[by_article[aid]["id"]]=src
                    break
        print(f"{day} page {page}: {len(images)}/{len(corpus)} photos",flush=True)
        save()
        if len(images)==len(corpus):
            break
    # A few exceptional articles may not be visible in the daily archive.
    # Look up their official share-photo metadata individually.
    missing=[d for d in corpus if d["id"] not in images]
    print("Missing after index:",len(missing),flush=True)
    for d in missing:
        if urlparse(d["url"]).hostname!="sport.detik.com":
            continue
        response=get(d["url"])
        if response is None:
            continue
        soup=BeautifulSoup(response.text,"html.parser")
        tag=soup.find("meta",property="og:image")
        src=tag.get("content","") if tag else ""
        if confirmed_img(src):
            images[d["id"]]=src
        print(f"Article lookup: {len(images)}/{len(corpus)} photos",flush=True)
        save()
except RuntimeError as exc:
    print(exc,flush=True)
finally:
    save()
print(f"Completed: {len(images)} known source photos for {len(corpus)} articles.",flush=True)
