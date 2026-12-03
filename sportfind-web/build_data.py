"""Membuat snapshot demo browser dari korpus proyek, tanpa koneksi internet."""
import ast, csv, json, re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA = ROOT.parent / "data"
raw = {d["id"]: d for d in json.loads((DATA / "raw_corpus.json").read_text())}
clean = json.loads((DATA / "clean_corpus.json").read_text())
out = []
raw_vocabulary = Counter()
for c in clean:
    r = raw[c["id"]]
    standard = re.findall(r"[^\W_]+", (r["title"] + " " + r["text"]).lower(), re.UNICODE)
    custom = c["content_clean"].split()
    raw_vocabulary.update(standard)
    path = r["url"].split("/")
    if len(path) > 3:
        category = path[3]
    else:
        category = "sport"
    snippet = re.sub(r"\s+", " ", r["text"]).strip()[:240]
    out.append({
        "id": c["id"], "title": r["title"], "url": r["url"],
        "snippet": snippet, "cat": category,
        "raw": dict(Counter(standard)), "clean": dict(Counter(custom)),
    })
notebook = json.loads((DATA.parent / "UAS_Search_Engine_DetikSport.ipynb").read_text())
pre = ast.parse("".join(notebook["cells"][11]["source"]))
lookup = {n.targets[0].id:n.value for n in pre.body if isinstance(n,ast.Assign)
          and isinstance(n.targets[0],ast.Name)}
stop = set(lookup["BASE_STOP"].args[0].func.value.value.split())
stop.update(lookup["DOMAIN_STOP"].args[0].func.value.value.split())
protected = ast.literal_eval(lookup["PROTECTED"])
syn_cell = ast.parse("".join(notebook["cells"][19]["source"]))
synonyms = ast.literal_eval(next(n.value for n in syn_cell.body if isinstance(n,ast.Assign)
                                and isinstance(n.targets[0],ast.Name) and n.targets[0].id=="synonyms"))
q_cell = ast.parse("".join(notebook["cells"][23]["source"]))
queries = ast.literal_eval(next(n.value for n in q_cell.body if isinstance(n,ast.Assign)
                              and isinstance(n.targets[0],ast.Name) and n.targets[0].id=="queries"))
words = {w for w,_ in raw_vocabulary.most_common(1200)}
words.update(re.findall(r"[a-z]+"," ".join(list(synonyms)+[v for xs in synonyms.values() for v in xs]+[q["text"].lower() for q in queries])))
from Sastrawi.Stemmer.StemmerFactory import StemmerFactory
stemmer = StemmerFactory().create_stemmer()
stem_map = {}
for word in sorted(words - stop):
    if word.isalpha() and word not in protected:
        stem = stemmer.stem(word)
        if stem != word:
            stem_map[word] = stem
metrics = list(csv.DictReader((DATA / "evaluation_summary.csv").open()))
per_query = list(csv.DictReader((DATA / "evaluation_per_query.csv").open()))
payload = {"documents": out, "metrics": metrics, "perQuery": per_query,
           "synonyms":synonyms,"stopwords":sorted(stop),"stemMap":stem_map,"queries":queries}
(ROOT / "dist" / "data.js").write_text(
    "window.SPORT_DATA = " + json.dumps(payload, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/") + ";\n",
    encoding="utf-8"
)
print(f"Snapshot: {len(out)} dokumen unik.")
