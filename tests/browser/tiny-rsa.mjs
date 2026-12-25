// RSA with tiny primes on a phone-sized touch screen: one whole encryption followed with Step
// alone; the factor guessed by touch and by keyboard; the two different endings, each announced
// once; the eavesdropper keeping its stated speed; the warning always in view; the scale-up
// meter and its assumptions; exact save and reload; nothing overflowing.

import { check, evaluate, tap, shot, device, labReady, sleep, reload, setControl, freshBrowser, section, finish, press, typeText } from './harness.mjs';

await device({ width: 390, height: 844, mobile: true });
await freshBrowser('labs/tiny-rsa.html');
await labReady();

const sim = (expression) => evaluate(`(() => { const s = window.wildMath.getSim(); return ${expression}; })()`);
const readout = (i) => evaluate(`document.querySelectorAll('.readouts dd')[${i}].textContent`);
const pause = () => evaluate('window.wildMath.pause()');
const banner = () => evaluate("document.querySelector('.rsa-banner').textContent");
const result = () => evaluate("document.querySelector('#rsa-guess-result').textContent");
const step = async (times = 1) => { for (let i = 0; i < times; i++) await tap('.transport .btn', 'Step'); await sleep(200); };
const start = async (label) => { await tap('.chip', label); await pause(); await tap('.transport .btn', 'Reset'); await sleep(350); };
const rows = () => evaluate(`[...document.querySelectorAll('.rsa-table tbody tr')].map((tr) => [...tr.children].map((td) => td.textContent))`);
const fill = async (text) => {
  await evaluate(`(() => { const el = document.querySelector('#rsa-guess'); el.scrollIntoView({ block: 'center' }); el.focus(); el.select(); })()`);
  await typeText(String(text));
  await sleep(80);
};
const guessByTouch = async (text) => { await fill(text); await tap('#rsa-try'); await sleep(250); };
/** Everything said to screen readers since the last call. */
await evaluate(`(() => {
  window.__said = [];
  const status = document.querySelector('[role="status"]');
  new MutationObserver(() => { if (status.textContent) window.__said.push(status.textContent); }).observe(status, { childList: true, characterData: true, subtree: true });
})()`);
const said = async () => { await sleep(120); return evaluate('window.__said.splice(0)'); };
const big = (base, exponent, modulus) => Number((BigInt(base) ** BigInt(exponent)) % BigInt(modulus));

section('the page at phone size');
await sleep(500);
const warning = await evaluate(`(() => { const el = document.querySelector('.rsa-warning'); const b = el.getBoundingClientRect(); return { text: el.textContent, height: b.height, inDetails: Boolean(el.closest('details')), shown: getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden' }; })()`);
check('the warning is on the page, outside any folded panel', warning.text === 'These are toys for learning. They protect nothing. Real software should use well-tested libraries.' && warning.height > 10 && warning.shown && !warning.inDetails, JSON.stringify(warning));
check('the default lock has an 8-bit N', (await sim('s.key.n')) >= 128 && (await sim('s.key.n')) <= 255 && (await sim('s.key.p * s.key.q === s.key.n')));
const stage = await evaluate(`(document.querySelector('.stage canvas').closest('[aria-label]') || document.querySelector('.stage [aria-label]'))?.getAttribute('aria-label') || ''`);
check('the picture is described in words', stage.length > 20, stage);
await shot('tiny-rsa-default');

section('one whole encryption, with Step alone');
await start('Eight bits');
await setControl('cracker', false);
await sleep(200);
const key = await sim('({ ...s.key })');
const word = await sim('s.puzzle.word');
const plain = await sim('s.puzzle.plain');
const cipher = await sim('s.puzzle.cipher');
check('before the first Step nothing is published', (await readout(0)) === 'not made yet' && /^A lock is being made/.test(await banner()), `${await readout(0)} | ${await banner()}`);
check('the table lists the message, with nothing sent', JSON.stringify((await rows()).map((r) => r.slice(0, 3))) === JSON.stringify([...word].map((ch, i) => [ch, String(plain[i]), '–'])), JSON.stringify(await rows()));
await said();
await step();
check('Step 1: the primes are chosen, and still nothing is public', (await sim('s.lockStage')) === 1 && (await readout(0)) === 'not made yet');
await step();
check('Step 2: N is published', (await sim('s.lockStage')) === 2 && (await readout(0)) === `N = ${key.n}`, await readout(0));
await step();
check('Step 3: e is published', (await readout(0)) === `N = ${key.n}, e = ${key.e}`, await readout(0));
await step();
let heard = await said();
check('Step 4: d is worked out and kept off the page, and each of the four Steps said what it did', (await sim('s.lockStage')) === 4 && heard.length === 4 && /^The owner picks two prime numbers/.test(heard[0]) && heard[1].includes(`N = ${key.n}`) && heard[2].includes(`e = ${key.e}`) && /works out d from the two primes and keeps it secret/.test(heard[3]) && !(await evaluate(`document.querySelector('.rsa-banner').textContent.includes('d = ')`)), heard.join(' | '));
check('the key really is a key: e × d leaves 1 on division by λ', (key.e * key.d) % key.lambda === 1 && key.e !== key.d, JSON.stringify(key));
for (let i = 0; i < word.length; i++) {
  await step();
  const table = await rows();
  const good = table[i][2] === String(cipher[i]) && table[i][3] === '–' && (i + 1 >= word.length || table[i + 1][2] === '–') && cipher[i] === big(plain[i], key.e, key.n);
  if (!good || i === 0) check(`Step ${5 + i}: “${word[i]}” = ${plain[i]} is sent as ${plain[i]}^${key.e} mod ${key.n} = ${cipher[i]}, one letter and no more`, good, JSON.stringify(table));
}
check('every letter is sent, none read back yet', JSON.stringify(await sim('s.progress')) === JSON.stringify({ round: 0, sent: word.length, received: 0 }) && (await readout(2)) === cipher.join(' '), await readout(2));
check('the eavesdropper’s column shows numbers it cannot read', (await rows()).every((r, i) => r[4] === `${cipher[i]}, unreadable`), JSON.stringify(await rows()));
for (let i = 0; i < word.length; i++) {
  await step();
  const table = await rows();
  const good = table[i][3] === word[i] && big(cipher[i], key.d, key.n) === plain[i];
  if (!good || i === 0) check(`“${word[i]}” comes back: ${cipher[i]}^${key.d} mod ${key.n} = ${plain[i]}`, good, JSON.stringify(table));
}
heard = await said();
check('the message that arrives is the message that was sent', (await rows()).map((r) => r[3]).join('') === word && JSON.stringify(await sim('s.progress')) === JSON.stringify({ round: 0, sent: word.length, received: word.length }));
check('each Step said its one letter: out as a number, back as the letter, and never the value of d', heard.length === 2 * word.length && [...word].every((ch, i) => heard[i] === `Sent “${ch}”, which is the number ${plain[i]}: ${plain[i]}${[...String(key.e)].map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[c]).join('')} divided by ${key.n} leaves ${cipher[i]}.` && heard[word.length + i] === `Received ${cipher[i]}: ${cipher[i]} to the secret power d, divided by ${key.n}, leaves ${plain[i]}, which is “${ch}”.`), heard.join(' | '));
check('with the eavesdropper off, nothing was divided', (await sim('s.tried')) === 0 && (await readout(1)) === 'switched off', await readout(1));
await shot('tiny-rsa-sent-and-back');
await setControl('beat', 6);
await step();
await step();
const beatsBefore = await sim('s.beats');
await step();
check('Step is still exactly one beat at six letters a second', (await sim('s.beats')) === beatsBefore + 1);
await setControl('beat', 3);
await setControl('cracker', true);

section('guessing a factor by touch');
await start('Tiny lock');
const tiny = await sim('({ ...s.key })');
await guessByTouch(tiny.p);
check('before N is published a guess is turned away', /N has not been published yet/.test(await result()) && (await sim('s.hand.length')) === 0, await result());
await step(2);
const wrong = [4, 6, 8, 9, 10].find((v) => tiny.n % v !== 0);
await said();
await guessByTouch(wrong);
heard = await said();
check('a wrong number gives its division and remainder, and wins nothing', (await result()) === `${tiny.n} ÷ ${wrong} = ${Math.floor(tiny.n / wrong)}, remainder ${tiny.n % wrong}. Not a factor.` && (await sim('s.cracked')) === false && heard.some((t) => /Not a factor/.test(t)), `${await result()} | ${heard.join(' | ')}`);
await guessByTouch(wrong);
check('the same number again is not counted twice', /You had tried it already/.test(await result()) && (await sim('s.hand.length')) === 1, await result());
await guessByTouch('abc');
check('letters are turned away in plain words', (await result()) === `Type a whole number from 2 to ${tiny.n - 1}.`, await result());
await guessByTouch(1);
check('so is 1', (await result()) === `Type a whole number from 2 to ${tiny.n - 1}.` && (await sim('s.hand.length')) === 1, await result());
await said();
await guessByTouch(tiny.q);
heard = await said();
const handBanner = await banner();
check('a true factor wins for the person', (await sim('s.solvedBy')) === 'you' && handBanner.startsWith(`You found a factor before the eavesdropper: ${tiny.n} = ${tiny.p} × ${tiny.q}.`) && (await evaluate("document.querySelector('.rsa-banner').dataset.by")) === 'you' && (await result()) === `${tiny.n} ÷ ${tiny.q} = ${tiny.p} exactly. You have both primes.`, `${handBanner} | ${await result()}`);
check('and is announced once', heard.filter((t) => /^You found a factor/.test(t)).length === 1 && heard.length === 1, heard.join(' | '));
check('the banner says why it worked', /only because N is tiny/.test(handBanner), handBanner);
await guessByTouch(tiny.p);
check('after that a guess says the factors are already found', /already found/.test(await result()));
await step(8);
check('now the eavesdropper reads every letter as it is sent', (await rows()).filter((r) => r[2] !== '–').every((r) => r[4] === r[0]) && (await rows()).some((r) => r[2] !== '–'), JSON.stringify(await rows()));
await shot('tiny-rsa-hand-win');

section('guessing a factor by keyboard');
await start('Tiny lock');
await step(2);
const timeBefore = await sim('s.time');
await evaluate(`document.querySelector('[data-action="guess"]').scrollIntoView({ block: 'center' })`);
await tap('[data-action="guess"]');
await sleep(300);
check('the “Guess a factor” button in Controls moves to the box', await evaluate("document.activeElement === document.querySelector('#rsa-guess')"));
check('the box is named for screen readers, with the N to factor', (await evaluate(`document.querySelector('label[for="rsa-guess"]').textContent`)) === `Guess a factor of N = ${tiny.n}`);
await typeText(String(wrong));
await press(' ');
check('typing in the box, even a space, does not start the lab', (await evaluate('window.wildMath.paused')) === true && (await sim('s.time')) === timeBefore);
await fill(tiny.p);
await said();
await press('Enter');
await sleep(300);
heard = await said();
check('Enter divides: the smaller prime wins too', (await sim('s.solvedBy')) === 'you' && (await sim('s.time')) === timeBefore && heard.filter((t) => /^You found a factor/.test(t)).length === 1, `${await banner()} | ${heard.join(' | ')}`);

section('left alone, the eavesdropper wins');
await start('Tiny lock');
await said();
await evaluate('window.wildMath.play()');
for (let i = 0; i < 60 && !(await sim('s.cracked')); i++) await sleep(200);
await sleep(300);
heard = await said();
const machineBanner = await banner();
const foundAt = await sim('s.puzzle.foundAt');
check('the eavesdropper finds the smaller prime and is credited', (await sim('s.solvedBy')) === 'machine' && machineBanner.startsWith(`The eavesdropper found a factor on division ${foundAt}: ${tiny.n} = ${tiny.p} × ${tiny.q}.`) && machineBanner.includes(`d = ${tiny.d}`) && (await evaluate("document.querySelector('.rsa-banner').dataset.by")) === 'machine', machineBanner);
check('on the division it should: one for every prime up to p, at one a second', (await sim('s.tried')) === foundAt && (await sim('s.snapshot().at')) === foundAt * 120 && (await readout(1)) === `found ${tiny.p} × ${tiny.q}`, `${await sim('s.snapshot().at')} ${await readout(1)}`);
check('the two endings read differently', machineBanner !== handBanner && !/You found/.test(machineBanner) && !/eavesdropper found/.test(handBanner));
check('while playing, single letters are not announced, only the turns of the story', heard.filter((t) => /^Sent “|^Received /.test(t)).length === 0 && heard.filter((t) => /^The lock is made: N = /.test(t)).length === 1, heard.join(' | '));
check('its win is announced once, and failed divisions are not announced one by one', heard.filter((t) => /^The eavesdropper found a factor/.test(t)).length === 1 && heard.filter((t) => /leaves/.test(t)).length === 0, heard.join(' | '));
await sleep(2500);
await pause();
await shot('tiny-rsa-machine-win');

section('bigger numbers');
await start('Find the factors');
check('twelve bits: N is in the thousands and there are at most 18 primes to try', (await sim('s.key.n')) >= 2048 && (await sim('s.key.n')) <= 4095 && (await sim('s.most')) <= 18, `${await sim('s.key.n')} ${await sim('s.most')}`);
check('the jump map is offered only for small N', await evaluate(`(() => { const el = document.querySelector('#param-map'); return !el || !el.offsetParent; })()`));
await start('Hard for you, easy for it');
const twenty = await sim('({ n: s.key.n, p: s.key.p, foundAt: s.puzzle.foundAt, most: s.most })');
await evaluate('window.wildMath.play()');
await sleep(1000);
const early = await sim('s.cracked');
for (let i = 0; i < 40 && !(await sim('s.cracked')); i++) await sleep(150);
await pause();
check('twenty bits falls in under three seconds at 64 divisions a second', twenty.most <= 172 && (await sim('s.solvedBy')) === 'machine' && (await sim('s.snapshot().at')) === Math.ceil((twenty.foundAt * 120) / 64) && (await sim('s.snapshot().at')) <= 3 * 120, JSON.stringify({ twenty, at: await sim('s.snapshot().at'), early }));
await shot('tiny-rsa-twenty-bits');
await start('A real key');
await evaluate(`(() => {
  window.__frames = [];
  let last = 0;
  const tick = (now) => { if (last) window.__frames.push(now - last); last = now; if (window.__frames.length < 300) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
})()`);
await evaluate('window.wildMath.play()');
await sleep(2800);
await pause();
const frames = await evaluate('window.__frames.slice(10)');
check('at 24 bits and 256 divisions a second no frame takes longer than 50 ms', frames.length > 60 && Math.max(...frames) <= 50, `${frames.length} frames, worst ${Math.max(...frames).toFixed(1)} ms`);
check('the largest toy N is 24 bits, exactly', (await sim('s.key.n')) >= 2 ** 23 && (await sim('s.key.n')) < 2 ** 24 && (await sim('Number.isSafeInteger(s.key.e * s.key.d)')));

section('the panels under the picture');
await start('Eight bits');
await step(4);
await evaluate("document.querySelector('.rsa-secrets > summary').scrollIntoView({ block: 'center' })");
await tap('.rsa-secrets > summary');
await sleep(400);
const eight = await sim('({ ...s.key })');
const secrets = await evaluate("document.querySelector('.rsa-secrets-body').textContent");
check('“the secrets” shows p, q, λ and d, and the sum that ties e to d', secrets.includes(`p = ${eight.p} and q = ${eight.q}`) && secrets.includes(`which is ${eight.lambda}`) && secrets.includes(`d = ${eight.d}, because e × d = ${eight.e * eight.d} = ${(eight.e * eight.d - 1) / eight.lambda} × ${eight.lambda} + 1`) && /at least nine/.test(secrets), secrets.slice(0, 400));
if (!(await evaluate("document.querySelector('.rsa-scale').open"))) {
  await evaluate("document.querySelector('.rsa-scale > summary').scrollIntoView({ block: 'center' })");
  await tap('.rsa-scale > summary');
  await sleep(400);
}
const meterText = () => evaluate("document.querySelector('.rsa-scale').textContent");
check('the meter gives the 4096-bit figure as an estimate', /a real 4096-bit key would take about 5\.\d × 10¹⁷ years/.test(await meterText()) && /^5\.\d × 10¹⁷ years$/.test(await readout(3)), `${await readout(3)} | ${(await meterText()).slice(0, 160)}`);
check('with its assumptions beside it', /Assumed: the formula leaves out a term/.test(await meterText()) && /order of magnitude at best/.test(await meterText()) && /not a measurement/.test(await meterText()) && /about 2,700 core-years/.test(await meterText()));
check('it says nobody attacks RSA the toy’s way, and that no quantum computer able to do it exists', /Nobody attacks RSA this way/.test(await meterText()) && /No such machine has been built/.test(await meterText()) && /nobody tries RSA keys one by one/.test(await meterText()));
check('it never says 2 to the 4096', !/2⁴⁰⁹⁶ (keys|guesses) (to|would)/.test(await meterText()) && /is not 2⁴⁰⁹⁶ guesses of work/.test(await meterText()));
const inked = await evaluate(`(() => { const c = document.querySelector('.rsa-meter'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++; return { n, label: c.getAttribute('aria-label') || '' }; })()`);
check('the ruler is drawn and described in words', inked.n > 500 && /age of the universe/.test(inked.label) && /10 to the power 17 years/.test(inked.label), JSON.stringify(inked).slice(0, 400));
await setControl('real', 1024);
await setControl('cores', 6);
await sleep(300);
check('1024 bits with a million cores: months, not ages', /^\d{3} days$/.test(await readout(3)) && /a real 1024-bit key would take about \d{3} days/.test(await meterText()), await readout(3));
await setControl('real', 512);
await setControl('cores', 12);
await sleep(300);
const smallest = await readout(3);
await setControl('real', 4096);
await setControl('cores', 3);
await sleep(300);
check('both ends of the sliders give finite figures', !/NaN|Infinity|undefined/.test(`${smallest} ${await readout(3)} ${await meterText()}`) && /× 10²³ years/.test(await readout(3)), `${smallest} | ${await readout(3)}`);
await setControl('cores', 9);
await device({ width: 390, height: 3400, mobile: true });
await sleep(400);
await shot('tiny-rsa-panels');
await device({ width: 390, height: 844, mobile: true });
await sleep(300);

section('save and reload');
await start('Find the factors');
await step(9);
await guessByTouch(10);
await guessByTouch(15);
const savedState = await sim('JSON.stringify(s.snapshot())');
const savedRows = JSON.stringify(await rows());
await evaluate('window.wildMath.persist()');
await reload();
await labReady();
await sleep(400);
check('a reload restores the run exactly: the same beat, the same divisions, the same guesses by hand', (await sim('JSON.stringify(s.snapshot())')) === savedState && JSON.stringify(await rows()) === savedRows && (await sim('s.hand.join()')) === '10,15' && (await sim('s.tried')) === 3, savedState);

section('fit and finish');
check('no NaN, Infinity or undefined anywhere in the lab', !(await evaluate(`/NaN|Infinity|undefined/.test(document.querySelector('.lab').innerText)`)));
check('no sideways scrolling at 390 px', (await evaluate('document.documentElement.scrollWidth - window.innerWidth')) <= 0);
await evaluate(`document.querySelectorAll('.rsa-fold').forEach((d) => { d.open = true; })`);
await sleep(300);
check('still none with every panel open', (await evaluate('document.documentElement.scrollWidth - window.innerWidth')) <= 0, String(await evaluate('document.documentElement.scrollWidth - window.innerWidth')));
const small = await evaluate(`[...document.querySelectorAll('.aux button, .aux input, .aux summary, [data-action="guess"]')].filter((e) => e.offsetParent && (e.getBoundingClientRect().height < 43.5 || e.getBoundingClientRect().width < 43.5)).map((e) => (e.textContent.trim() || e.id).slice(0, 20))`);
check('the lab’s own box, buttons and panel headings are at least 44 px', small.length === 0, small.join(', '));
check('no long dashes in the lab’s words', !(await evaluate(`document.querySelector('.lab').innerText.includes('\\u2014')`)));
await device({ width: 1280, height: 620, mobile: false });
await reload();
await labReady();
await sleep(500);
const reach = await evaluate(`(() => { const last = document.querySelector('.rsa-scale'); const doc = document.scrollingElement; return { scrollable: doc.scrollHeight > innerHeight, bottom: last.getBoundingClientRect().bottom + scrollY, height: doc.scrollHeight }; })()`);
check('on a short, wide window the page still scrolls to everything under the picture', reach.bottom <= reach.height + 1, JSON.stringify(reach));
await shot('tiny-rsa-desktop');

finish();
