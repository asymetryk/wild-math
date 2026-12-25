// Explorer content for the Crack the key lab. The shape is described in core/explore.js and
// checked by tests/explore.test.js. Control ids must match the lab's params.

import { m } from '../core/explore.js';
import { saesEncrypt, saesDecrypt, padDecrypt } from '../labs/crack-the-key/model.js';
import { smallSearch, symmetricLog10Seconds, describeDuration, SECONDS_PER_YEAR, LOG10_YEAR, rsaLog10Seconds } from '../labs/shared/key-scale.js';

export const crackTheKeyExplore = {
  lab: 'crack-the-key',
  title: 'Crack the key',
  question: 'Why does one more bit double the thief’s work?',

  challenge: {
    goal: 'Open a tiny lock by hand, hand the job to a machine, then time it on 16 keys, 32 and 256. Then let the meter work out the same search at a real size.',
    levels: true,
    steps: [
      {
        title: 'Open a lock by hand',
        do: 'Someone scrambled a message by sliding every letter the same number of places along the alphabet. There are only 26 ways to do that, and each square on the board is one of them. Tap a square, press “Try this key”, and read what the message would say. All you know is that the real message starts with “msg”. Keep going until it does.',
        set: { cipher: 'caesar', cracker: false, rate: 1 },
        basic: [],
        done: (sim) => sim.status === 'solved' && sim.solvedBy === 'you',
        won: 'That is the key. You opened the lock by trying keys one after another, and a code-breaking machine does nothing cleverer. Press Next.',
      },
      {
        title: 'Let a machine try them',
        do: 'The same lock, and now the machine is switched on. It tries 2 shifts a second, in order from the first square. Press Reset to watch it from the start. It cannot take more than 13 seconds.',
        set: { cracker: true },
        basic: ['rate', 'cracker'],
      },
      { title: 'A lock with 16 keys', basic: ['bits', 'rate', 'cracker'], do: ['Computer keys are written in bits, each a 0 or a 1. Four secret bits: ', m('2<sup>4</sup> = 16', '2 to the power 4 equals 16'), ' keys, tried at 2 a second. Press Reset, then Play, and count the seconds until the key is found. It cannot take more than 8.'], set: { cipher: 'saes', bits: 4, rate: 1, cracker: true } },
      { title: 'One more bit', basic: ['bits', 'rate', 'cracker'], do: ['One more bit: ', m('2<sup>5</sup> = 32', '2 to the power 5 equals 32'), ' keys. A second board appears beside the first. The key is the same as before with one more secret bit, and the longest possible wait is now 16 seconds.'], set: { bits: 5 } },
      { title: 'Eight bits', basic: ['bits', 'rate', 'cracker'], do: ['Eight bits: 256 keys. The machine is turned up to 15 guesses a second, or you would wait two minutes.'], set: { bits: 8, rate: 4 } },
      { title: 'A real key', basic: ['bits', 'rate', 'cracker'], do: ['Now open “Scale it up” under the picture. It is set to a real key of 128 bits and an attacker making ', m('10<sup>9</sup>', '10 to the power 9'), ' guesses a second. Nothing is searched: read the figure.'], set: { real: 128, power: 9 } },
    ],
    success: ['Each added bit doubled the board and doubled the longest wait. Going from 8 bits to 128 is 120 more doublings, ', m('2<sup>120</sup> ≈ 1.3 × 10<sup>36</sup>', '2 to the power 120, about 1.3 times 10 to the power 36'), ' times the work. No machine you could buy makes up for that, which is why the meter reads about ', m('5.4 × 10<sup>21</sup>', '5.4 times 10 to the power 21'), ' years.'],
  },

  intuition: [
    'A key is a row of switches, each on or off. Every arrangement of the switches is one square on the board. Add a switch and every old arrangement comes in two versions, with the new switch off and with it on, so the board doubles.',
    'The thief knows how the lock works and has the scrambled message. What the thief lacks is the key, so the plan is the dullest one possible: try every square. A wrong key turns the message into rubbish and says nothing about how close it was. There is no “warmer” or “colder”.',
    ['Doubling is easy to underrate. Sixteen squares fit on a phone. Twelve doublings later there are 65,536, each a single dot. A real key is 128 switches, and its board would have about ', m('3.4 × 10<sup>38</sup>', '3.4 times 10 to the power 38'), ' squares. So the search on this page is not a small version of something that works. It is a demonstration of why it does not.'],
  ],

  equations: [
    {
      math: m('K = 2<sup>n</sup>', 'K equals 2 to the power n'),
      caption: 'The number of keys when n bits are secret. One more bit multiplies it by 2.',
    },
    {
      math: m('guesses on average = (K + 1) / 2', 'the average number of guesses equals K plus 1, divided by 2'),
      caption: 'If the right key is equally likely to be anywhere in the list, a search in order ends about half way through.',
    },
    {
      math: m('T ≈ 2<sup>n − 1</sup> / r', 'T is about 2 to the power n minus 1, divided by r'),
      caption: 'The average time at r guesses a second. For a large key the extra half a guess does not matter. This is the whole formula behind the meter.',
    },
  ],

  variables: [
    { symbol: m('n', 'n'), meaning: 'How many bits of the key are secret. In the toy lock the rest are given away.', control: 'bits' },
    { symbol: m('K', 'capital K'), meaning: 'The number of keys left to try: the number of squares on the board.' },
    { symbol: m('r', 'r'), meaning: 'Guesses a second. For the toy machine it is this slider.', control: 'rate' },
    { symbol: m('T', 'capital T'), meaning: 'The time an average search takes.' },
    { symbol: m('n<sub>real</sub>', 'n real'), meaning: 'The size of a real key, for the meter. Nothing is searched at this size.', control: 'real' },
    { symbol: m('r<sub>real</sub>', 'r real'), meaning: 'The speed you grant a real attacker, as a power of ten. It is an assumption, not a measurement.', control: 'power' },
  ],

  example: {
    title: 'One formula, three sizes of key',
    steps: [
      ['Eight secret bits give ', m('2<sup>8</sup> = 256', '2 to the power 8 equals 256'), ' keys. At 8 guesses a second the whole board takes ', m('256 / 8 = 32', '256 divided by 8 equals 32'), ' seconds.'],
      ['On average the key turns up after ', m('(256 + 1) / 2 = 128.5', '256 plus 1, divided by 2, equals 128.5'), ' guesses, which is about 16 seconds.'],
      ['The old DES standard had 56-bit keys. Half of them is ', m('2<sup>55</sup> ≈ 3.6 × 10<sup>16</sup>', '2 to the power 55, about 3.6 times 10 to the power 16'), '. At ', m('10<sup>9</sup>', '10 to the power 9'), ' guesses a second that is about ', m('3.6 × 10<sup>7</sup>', '3.6 times 10 to the power 7'), ' seconds.'],
      ['A year is about ', m('3.16 × 10<sup>7</sup>', '3.16 times 10 to the power 7'), ' seconds, so the 56-bit search averages about 1.1 years.'],
      ['Add 24 bits to reach 80. The time is multiplied by ', m('2<sup>24</sup> ≈ 16.8 million', '2 to the power 24, about 16.8 million'), ', which makes about 19 million years.'],
    ],
    result: ['Sixteen seconds, a year, and 19 million years, from one formula and one speed. The only thing that changed was the number of bits.'],
    check() {
      const toy = smallSearch(256, 8);
      const seconds56 = (2n ** 55n) / (10n ** 9n);
      const years56 = Number(seconds56) / SECONDS_PER_YEAR;
      const years80 = Number((2n ** 79n) / (10n ** 9n) / BigInt(SECONDS_PER_YEAR));
      const meter56 = 10 ** (symmetricLog10Seconds(56, 9) - LOG10_YEAR);
      const meter80 = 10 ** (symmetricLog10Seconds(80, 9) - LOG10_YEAR);
      const growth = Number(2n ** 120n);
      // the designers' own example for the toy cipher, and the pad's count, quoted further down
      const scrambled = saesEncrypt(0x6F6B, 0xA73B);
      const back = saesDecrypt(scrambled, 0xA73B);
      const pairs = new Set();
      for (let key = 0; key < 1024; key++) pairs.add(padDecrypt('ok', key));
      // the figures quoted for the 1998 machine and for RSA
      const sweepDays = Number(2n ** 56n) / 9e10 / 86400;
      const share = (56 * 3600 * 9e10) / Number(2n ** 56n);
      const rsaYears = rsaLog10Seconds(4096, 9) - LOG10_YEAR;
      const ok = toy.worst === 32 && toy.average === 16.0625
        && seconds56 === 36028797n && Math.abs(years56 - 1.14) < 0.005 && Math.abs(meter56 / years56 - 1) < 1e-6
        && years80 > 19.1e6 && years80 < 19.2e6 && Math.abs(meter80 / years80 - 1) < 1e-6
        && 2 ** 24 === 16777216 && growth > 1.32e36 && growth < 1.34e36
        && describeDuration(symmetricLog10Seconds(128, 9)) === '5.4 × 10²¹ years'
        && scrambled === 0x0738 && back === 0x6F6B && pairs.size === 1024
        && sweepDays > 9.2 && sweepDays < 9.3 && share > 0.24 && share < 0.26
        && rsaYears > 17 && rsaYears < 18.5;
      return {
        ok,
        detail: `8 bits at 8 guesses a second: ${toy.worst} s at worst, ${toy.average} s on average; 56 bits at a billion a second: ${seconds56} s, ${years56.toFixed(2)} years; 80 bits: ${(years80 / 1e6).toFixed(1)} million years; the toy cipher turns 6F6B into ${scrambled.toString(16).toUpperCase().padStart(4, '0')} under key A73B, as its designers published, and back again; the pad’s 1,024 keys give ${pairs.size} different answers`,
      };
    },
  },

  proof: {
    kind: 'proof',
    title: 'The one-time pad gives nothing away',
    claim: ['Scramble a message of n bits by adding a key of n bits to it, bit by bit, where the key was chosen at random with every key equally likely. Then the scrambled message tells an eavesdropper nothing about the message: each possible message is exactly as likely after seeing it as before (Shannon, 1949).'],
    hypotheses: [
      'The key is as long as the message.',
      'The key is chosen at random, every key equally likely, without regard to the message.',
      'The key is secret and is used for one message only.',
      ['Adding bit by bit means XOR: ', m('0 ⊕ 0 = 0, 0 ⊕ 1 = 1, 1 ⊕ 0 = 1, 1 ⊕ 1 = 0', '0 with 0 gives 0, 0 with 1 gives 1, 1 with 0 gives 1, and 1 with 1 gives 0'), '. Adding the same thing twice undoes it.'],
    ],
    steps: [
      { title: 'One key for every message', text: ['Write ', m('c = m ⊕ k', 'c equals m X O R k'), ' for the scrambled message. Fix any c and any candidate message m of the same length. Adding m to both sides gives ', m('k = c ⊕ m', 'k equals c X O R m'), '. So exactly one key turns m into c, whatever m is.'] },
      { title: 'Every message is equally able to produce c', text: ['If the message is m, the eavesdropper sees c exactly when the key happens to be ', m('c ⊕ m', 'c X O R m'), '. Every key has the same chance, ', m('1 / 2<sup>n</sup>', '1 over 2 to the power n'), ', so the chance of seeing c is ', m('1 / 2<sup>n</sup>', '1 over 2 to the power n'), ' whichever message was sent.'] },
      { title: 'So seeing c changes nothing', text: ['Suppose the eavesdropper thought message m had probability ', m('P(m)', 'P of m'), ' beforehand. By Bayes’ rule the probability after seeing c is ', m('P(m) · 2<sup>−n</sup>', 'P of m times 2 to the power minus n'), ' divided by the sum of the same expression over all messages. The factor ', m('2<sup>−n</sup>', '2 to the power minus n'), ' cancels and the probabilities add up to 1, leaving ', m('P(m)', 'P of m'), ' exactly.'] },
      { title: 'What the lab shows', text: ['In the lab the message is two symbols of five bits, so ', m('n = 10', 'n equals 10'), ' and there are 1,024 keys. By step 1, trying all 1,024 keys on the scrambled pair produces each of the 1,024 possible pairs exactly once. The search finishes with a complete list of everything the message could have been.'] },
    ],
    conclusion: ['Trying every key does finish against a one-time pad. It returns every possible message and no reason to prefer one. The price is in the hypotheses: a random key as long as everything you will ever send, shared in advance and never used twice. Use a pad twice and the proof no longer applies. Practical ciphers such as AES use short keys instead, and give up the proof.'],
  },

  proved: [
    'Proved above: a one-time pad used as stated gives an eavesdropper nothing.',
    ['Proved by counting: n bits can be set in ', m('2<sup>n</sup>', '2 to the power n'), ' ways, because each extra bit doubles the number. If the right key is equally likely to be first, second, and so on up to last of K, the average number of guesses is the average of the numbers 1 to K, which is ', m('(K + 1) / 2', 'K plus 1, divided by 2'), '.'],
    ['Checked by computer, key by key, in this site’s tests: the toy cipher here reproduces its designers’ published example and a second worked example from a university course, decryption undoes encryption for every one of the 65,536 blocks, and in every puzzle tested exactly one key passes the eavesdropper’s test.'],
  ],
  simulated: [
    'Not proved by anyone: that real AES has no shortcut. The meter assumes that the only attack is to try keys. For AES that is a belief, resting on more than twenty years of public attempts that have found nothing practical. It is not a theorem.',
    ['The attacker’s speed is an assumption that you set. A billion guesses a second is the usual round figure for one fast machine. For comparison, the machine that broke DES in 1998 tested about ', m('9 × 10<sup>10</sup>', '9 times 10 to the power 10'), ' keys a second.'],
    'The toy lock is tiny on purpose. Simplified AES has a 16-bit key, and the lab gives most of that away. It also scrambles each pair of letters separately, which a real system must never do, because repeated pairs would show. Nothing on this page should be used to protect anything.',
    ['The eavesdropper’s test is a guess about the message: it starts “msg:” and continues in small letters. A wrong key passes the “msg:” part by accident about once in ', m('2<sup>32</sup>', '2 to the power 32'), ' tries, so a full search of 65,536 keys meets a false match about once in 65,000 puzzles. If one ever passes the whole test, the lab says so.'],
    ['RSA and other public-key locks are not searched key by key, so their sizes cannot be read off this meter. The figure given there for a 4096-bit RSA key scales a factoring run of 2020 by a formula that leaves out a term, ignores memory, and assumes no better method appears. A published table of comparable strengths rates a 2048-bit RSA key about equal to a 112-bit key of the kind searched here, and 3072 bits about equal to 128.'],
    ['The meter assumes ordinary computers. The best known quantum method for this kind of search, Grover’s algorithm, would need about ', m('2<sup>n/2</sup>', '2 to the power n over 2'), ' steps where trying keys needs ', m('2<sup>n − 1</sup>', '2 to the power n minus 1'), '. That halves the number of bits that count, which is one reason 256-bit keys exist. No machine able to run it on keys of real size is known.'],
  ],

  prerequisites: [
    'Powers of two: what doubling again and again does to a number.',
    'Binary: a key as a row of bits, each 0 or 1.',
    'For the proof: XOR, and what it means for one outcome to be as likely as another.',
  ],

  related: [
    { lab: 'automata', why: 'Rule 30 turns one simple rule into a stream of bits that looks random. A cipher wants the same look, with a key that undoes it.' },
    { lab: 'recurrences', why: 'Doubling is the simplest rule of growth: each term is twice the last. Compare it with the gentler growth of the Fibonacci numbers.' },
    { lab: 'lorenz', why: 'There a tiny change in the start grows until prediction fails. Here a key that is wrong by a single bit gives rubbish, with no sign of being close.' },
  ],

  application: {
    kind: 'documented',
    text: 'DES, a United States standard from 1977, had 56-bit keys. In July 1998 a machine built for the purpose by the Electronic Frontier Foundation, with 1,856 custom chips testing about 90 billion keys a second, found a DES key in 56 hours. At that speed 56 hours covers about a quarter of the keys, and the whole list takes nine days. That settled the argument about whether 56 bits were enough. The replacement standard, AES, has keys of 128 bits or more.',
    source: 3,
  },

  sources: [
    { authors: 'C. E. Shannon', year: 1949, title: 'Communication theory of secrecy systems', where: 'Bell System Technical Journal 28, 656–715', url: 'https://doi.org/10.1002/j.1538-7305.1949.tb00928.x' },
    { authors: 'M. A. Musa, E. F. Schaefer and S. Wedig', year: 2003, title: 'A simplified AES algorithm and its linear and differential cryptanalyses', where: 'Cryptologia 27, 148–177', url: 'https://doi.org/10.1080/0161-110391891838' },
    { authors: 'Electronic Frontier Foundation', year: 1998, title: 'Cracking DES: Secrets of Encryption Research, Wiretap Politics and Chip Design', where: 'O’Reilly' },
    { authors: 'National Institute of Standards and Technology', year: 2001, title: 'Advanced Encryption Standard (AES), FIPS 197', where: 'NIST, updated 2023', url: 'https://doi.org/10.6028/NIST.FIPS.197-upd1' },
    { authors: 'E. Barker', year: 2020, title: 'Recommendation for Key Management: Part 1, General (SP 800-57 Part 1, Revision 5)', where: 'NIST', url: 'https://doi.org/10.6028/NIST.SP.800-57pt1r5' },
    { authors: 'F. Boudot, P. Gaudry, A. Guillevic, N. Heninger, E. Thomé and P. Zimmermann', year: 2022, title: 'The state of the art in integer factoring and breaking public-key cryptography', where: 'IEEE Security and Privacy 20(2), 80–86', url: 'https://doi.org/10.1109/MSEC.2022.3141918' },
    { authors: 'S. Gordon', year: 2009, title: 'Simplified AES example', where: 'Course notes for CSS 322, Sirindhorn International Institute of Technology', url: 'https://www.sandilands.info/sgordon/teaching/reports/simplified-aes-example.pdf' },
  ],
};
