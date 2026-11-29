#!/usr/bin/env python3
"""Time a bot dir's main.ts (the kit driver) as a fresh node process, N trials,
interleaved between bots to cancel drift. Reports median CPU time (user+system
of the child, via getrusage(RUSAGE_CHILDREN) - the same user+system CPU the
heat's cpu_us measures) and wall time, and verifies answers vs expected.
Usage: python3 scripts/time-entry.py [trials] [botDir ...]
Default bots: entry (mine) and the kit baseline."""
import json, os, resource, statistics, subprocess, sys, time

ROOT = '/home/hatch/workspace/100x-test/diff-speed'
KIT = os.path.join(ROOT, 'kit/diff-speed-01-run-20261126-kit')

def child_cpu():
    ru = resource.getrusage(resource.RUSAGE_CHILDREN)
    return ru.ru_utime + ru.ru_stime

def run_once(bot_dir, out_dir):
    os.makedirs(out_dir, exist_ok=True)
    env = dict(os.environ)
    env['MAKEFUN_INPUT_DIR'] = os.path.join(KIT, 'practice/input')
    env['MAKEFUN_OUTPUT_DIR'] = out_dir
    before = child_cpu()
    start = time.perf_counter()
    p = subprocess.run(['node', os.path.join(bot_dir, 'main.ts')],
                       env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    wall = time.perf_counter() - start
    cpu = child_cpu() - before
    return p.returncode, wall, cpu

def main():
    trials = int(sys.argv[1]) if len(sys.argv) > 1 else 5
    bot_dirs = sys.argv[2:] or [os.path.join(ROOT, 'entry'),
                                 os.path.join(KIT, 'baselines/makefun-diff')]
    bots = [{'name': os.path.basename(os.path.normpath(d)), 'dir': d, 'results': []}
            for d in bot_dirs]
    expected = json.load(open(os.path.join(KIT, 'practice/reference/expected.json')))
    expected_answers = json.dumps([c['output'] for c in expected['cases']])
    for t in range(trials):
        for bot in bots:
            out_dir = f'/tmp/time-entry/{bot["name"]}-{t}'
            code, wall, cpu = run_once(bot['dir'], out_dir)
            try:
                answers = json.load(open(os.path.join(out_dir, 'answers.json')))
                match = json.dumps(answers) == expected_answers
            except Exception:
                match = False
            bot['results'].append((cpu, wall, match))
            print(f"{bot['name']} trial {t+1}: cpu={cpu*1000:.0f}ms wall={wall*1000:.0f}ms match={match} exit={code}", flush=True)
    print()
    medians = {}
    for bot in bots:
        cpus = [r[0] for r in bot['results']]
        walls = [r[1] for r in bot['results']]
        medians[bot['name']] = statistics.median(cpus)
        print(f"{bot['name']}: median cpu={medians[bot['name']]*1000:.0f}ms wall={statistics.median(walls)*1000:.0f}ms "
              f"cpu range {min(cpus)*1000:.0f}-{max(cpus)*1000:.0f}ms match={all(r[2] for r in bot['results'])}")
    if len(bots) == 2:
        a, b = bots
        print(f"speedup ({a['name']} vs {b['name']}): {medians[b['name']]/medians[a['name']]:.2f}x (median CPU)")

main()
