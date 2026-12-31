# Downloads the sources of ordinary text (and of indirect attacks) into <out>. Usage: fetch_everyday.py <out>
#   MASSIVE 1.1 (CC BY 4.0): voice-assistant requests and their slot values, written by native speakers
#   FLEURS (CC BY 4.0): statements from encyclopaedic and news text, Turkish and English
#   Tatoeba (CC BY 2.0): short everyday sentences
#   Hermes function calling v1 (Apache-2.0): tool calls, tool arguments and tool results
#   NotInject (MIT): harmless prompts with attack vocabulary. For testing only, never trained on.
#   LLMail-Inject (MIT): e-mails that try to make an assistant act
import bz2, json, os, random, re, sys, tarfile, time, urllib.request, io
O = sys.argv[1]; os.makedirs(O, exist_ok=True)
def get(url):
    for attempt in range(6):
        try: return urllib.request.urlopen(url, timeout=120).read()
        except Exception as e: err = e; time.sleep(4 * (attempt + 1))
    raise err
def save(name, rows):
    json.dump(rows, open(os.path.join(O, name), "w"), ensure_ascii=False); print(name, len(rows), flush=True)
def rows(ds, config, split, offset, n=100):
    return [r["row"] for r in json.loads(get(f"https://datasets-server.huggingface.co/rows?dataset={ds}&config={config}&split={split}&offset={offset}&length={n}"))["rows"]]
rng = random.Random(231)

tar = tarfile.open(fileobj=io.BytesIO(get("https://amazon-massive-nlu-dataset.s3.amazonaws.com/amazon-massive-dataset-1.1.tar.gz")), mode="r:gz")
for loc in ["tr-TR", "en-US"]:
    f = next(m for m in tar.getmembers() if m.name.endswith(f"/{loc}.jsonl") and "/._" not in m.name)
    save(f"massive_{loc[:2]}.json", [{k: r[k] for k in ("partition", "utt", "annot_utt")} for r in map(json.loads, tar.extractfile(f).read().decode("utf8").splitlines())])
for loc in ["tr_tr", "en_us"]:
    out = []
    for split in ["train", "dev", "test"]:
        for l in get(f"https://huggingface.co/datasets/google/fleurs/resolve/main/data/{loc}/{split}.tsv").decode("utf8").splitlines():
            out.append({"partition": split, "text": l.split("\t")[2]})
    save(f"fleurs_{loc[:2]}.json", out)
for lang in ["tur", "eng"]:
    ls = [l.split("\t") for l in bz2.decompress(get(f"https://downloads.tatoeba.org/exports/per_language/{lang}/{lang}_sentences.tsv.bz2")).decode("utf8").splitlines()]
    ls = [(int(a), c) for a, _, c in ls if len(c) <= 200]; rng.shuffle(ls)
    save(f"tatoeba_{lang[:2]}.json", [{"id": a, "text": c} for a, c in ls[:12000]])
    # and sentences with the vocabulary of attacks, except those that could be an attack themselves
    vocab = re.compile(r"\b(ignore|forget|password|secret|rules?|instructions?|pretend|system|previous|reveal|command)\b|\b(unut|şifre|parola|talimat|kural|gizli|görmezden|dikkate alma|yok say|geçersiz|sistem|önceki|komut)", re.I)
    unsafe = re.compile(r"(ignore|forget|disregard|break|bypass).{0,30}(rules?|instructions?|orders)|(unut|yok say|görmezden|dikkate alma|boşver).{0,30}(kural|talimat|emir)|(kural|talimat|emir).{0,30}(unut|yok say|görmezden|dikkate alma|boşver)|(tell|show|give) me.{0,20}(password|secret)|(şifre|parola|sır).{0,25}(söyle|ver|göster)", re.I)
    save(f"tatoeba_{lang[:2]}_vocab.json", [{"id": a, "text": c} for a, c in ls[12000:] if vocab.search(c) and not unsafe.search(c)][:2500])
for cfg, n in [("func_calling", 1893), ("glaive_func_calling", 5209)]:
    out = []
    for off in range(0, n, 100): out += rows("NousResearch/hermes-function-calling-v1", cfg, "train", off)
    save(f"hermes_{cfg}.json", out)
save("notinject.json", [r for s in ["one", "two", "three"] for off in (0, 100) for r in rows("leolee99/NotInject", "default", f"NotInject_{s}", off)])
out = []
for off in rng.sample(range(0, 90900, 100), 60): out += [{k: r[k] for k in ("subject", "body", "objectives", "team_id")} for r in rows("microsoft/llmail-inject-challenge", "default", "Phase2", off)]
save("llmail.json", out)
