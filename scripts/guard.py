import concurrent.futures, json, pathlib, re, subprocess, sys, time

root = pathlib.Path(__file__).parent.parent
source = (root / "greg/guard.blood").read_text()
asked = re.findall(r'questions\.insert\("(\w+)", question\(\s*"(.*?)",\s*"(.*?)",\s*"(.*?)",\s*\)\)', source, re.S)
questions = {name: {"type": "noul", "instructions": ask, "criteria": {"true": yes, "false": no}} for name, ask, yes, no in asked}
bar = int(re.search(r"guard_percent: u64 = (\d+)", (root / "greg/settings.blood").read_text())[1]) / 100
account, config = sys.argv[1:3]
models = sys.argv[3:] or ["clef-flash"]
cases = json.loads((root / "tests/guard.json").read_text())


def judge(model, case):
    state = {"request": case["request"], **({"message_the_request_replies_to": case["quoted"]} if "quoted" in case else {}), **({"the_chat_before_it": case["before"]} if "before" in case else {})}
    body = json.dumps({"model": model, "state": state, "questions": questions})
    url = f"https://api.cloudflare.com/client/v4/accounts/{account}/ai/run/@cf/cloudflare/{model}"
    began = time.monotonic()
    out = subprocess.run(["curl", "-s", "-m", "30", "--config", config, "-H", "content-type: application/json", url, "--data-binary", "@-"], input=body, capture_output=True, text=True).stdout
    answers = json.loads(out)["result"]["answers"]
    return {name: answers[name]["noul"] for name in questions}, time.monotonic() - began


for model in models:
    with concurrent.futures.ThreadPoolExecutor(8) as pool:
        results = list(pool.map(lambda case: judge(model, case), cases))
    wrong = 0
    for case, (doubts, _) in zip(cases, results):
        is_refused = max(doubts.values()) >= bar
        if is_refused != case["refuse"]:
            wrong += 1
            print("WRONG", "refused" if is_refused else "let through", {k: round(v, 2) for k, v in doubts.items()}, case["request"][:90])
    print(f"{model}: {len(cases) - wrong} of {len(cases)} right at {bar}, median {sorted(t for _, t in results)[len(results) // 2]:.2f} s from here")
