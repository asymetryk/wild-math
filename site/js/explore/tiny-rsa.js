// Explorer content for the RSA with tiny primes lab. The shape is described in core/explore.js
// and checked by tests/explore.test.js. Control ids must match the lab's params.

import { m } from '../core/explore.js';
import { makeKey, modPow, encrypt, decrypt, trialDivision, fixedPointCount } from '../labs/tiny-rsa/model.js';
import { rsaLog10Seconds, rsaLog10CoreYears, gpuYearLog10CoreYears, describeDuration, LOG10_YEAR, RSA_GPU_RECORD } from '../labs/shared/key-scale.js';

export const tinyRsaExplore = {
  lab: 'tiny-rsa',
  title: 'RSA with tiny primes',
  question: 'How can everyone have the lock while only one person has the key?',

  challenge: {
    goal: 'Split a small N by hand, race a machine on a bigger one, then watch 20 bits fall. Then let the meter work out the same job at a real size.',
    levels: true,
    steps: [
      {
        title: 'Split a small number',
        do: 'This lock is a number, N. It appears under the picture in a moment. N was made by multiplying two prime numbers, and those two primes are the key. Here N is below 64. Which two primes multiply to give it? Type one into “Guess a factor of N” under the picture and press Divide.',
        set: { size: 6, beat: 2, guesses: 0, cracker: false, map: false },
        basic: [],
        done: (sim) => sim.solvedBy === 'you',
        won: 'You have the key. With the two primes anyone can read the message. That was possible only because N is tiny. Press Next.',
      },
      {
        title: 'Race the eavesdropper',
        do: 'A bigger N, below 256, and now an eavesdropper is after it too. It divides N by 2, 3, 5, 7 and so on, one prime a second, and needs at most 6 tries. See if you can find a factor first. You will probably lose: this is a job for a machine.',
        set: { size: 8, cracker: true },
        basic: ['cracker', 'guesses'],
      },
      {
        title: 'What the lock is for',
        do: 'The eavesdropper is off. Watch the ring. Each letter of the message is a number, the lock sends it to a different number, and that is what travels. Only the key brings it back. “The message, letter by letter” under the picture lists each one.',
        set: { cracker: false, map: true },
        basic: [],
      },
      { title: 'Twelve bits', basic: ['size', 'cracker', 'guesses'], do: ['Twelve bits: N is in the thousands. The eavesdropper divides by 2, 3, 5, 7 and so on, one prime a second, and has at most 18 to try. Try a few numbers yourself. A wrong guess tells you its remainder and nothing more.'], set: { size: 12, cracker: true } },
      { title: 'Twenty bits', basic: ['size', 'cracker', 'guesses'], do: ['Twenty bits: N is around a million and there are at most 172 primes to try. By hand that is an evening’s work. At 64 divisions a second it is over in under three seconds.'], set: { size: 20, guesses: 6 } },
      { title: 'A real key', basic: ['size', 'cracker', 'guesses'], do: ['Now open “Scale it up” under the picture. It is set to a real key of 4096 bits and an attacker with ', m('10<sup>9</sup>', '10 to the power 9'), ' processor cores. Nothing is factored: read the figures.'], set: { real: 4096, cores: 9 } },
    ],
    success: ['The toy fell every time because its N was tiny, not because the idea is weak. At 4096 bits even the best method known comes out at about ', m('5 × 10<sup>17</sup>', '5 times 10 to the power 17'), ' years with a billion cores, by a rough estimate. The lock holds only as long as factoring stays that hard, and nobody has proved that it will.'],
  },

  intuition: [
    'Think of a padlock that snaps shut without a key. You could hand open padlocks to everyone you know. Anyone can lock a box with one, and only you can open it. RSA is that padlock made of arithmetic. The lock is two numbers, N and e, which you publish. The key is a third number, d, which you keep.',
    ['The ring holds every number from 0 up to ', m('N − 1', 'N minus 1'), '. To send a letter, take its number, raise it to the power e, divide by N and keep the remainder. On the ring that is a jump to some other point, and the jumps land all over the place. Raising the result to the power d jumps straight back.'],
    'The eavesdropper sees the lock and every number that travels. What it lacks is d. The known way to get d is to split N into the two primes it was made from. With a tiny N that takes a handful of divisions. With a real N nobody knows how to do it in any reasonable time.',
  ],

  equations: [
    {
      math: m('N = p · q', 'N equals p times q'),
      caption: 'The public number is the product of two secret primes.',
    },
    {
      math: m('c = m<sup>e</sup> mod N', 'c equals m to the power e, mod N'),
      caption: 'Encrypting: raise the message to the public power and keep the remainder after dividing by N.',
    },
    {
      math: m('m = c<sup>d</sup> mod N', 'm equals c to the power d, mod N'),
      caption: 'Decrypting: the same operation with the secret power.',
    },
    {
      math: m('e · d = 1 + k · λ,   λ = lcm(p − 1, q − 1)', 'e times d equals 1 plus k times lambda, where lambda is the least common multiple of p minus 1 and q minus 1'),
      caption: 'What makes d the partner of e. Working out λ needs p and q, which is why the primes must stay secret.',
    },
  ],

  variables: [
    { symbol: m('N', 'capital N'), meaning: 'The public number, a product of two primes. This slider sets how many bits it has.', control: 'size' },
    { symbol: m('p, q', 'p and q'), meaning: 'The two secret primes. The seed picks them.' },
    { symbol: m('e', 'e'), meaning: 'The public power. The lab takes the smallest odd number that shares no factor with λ, is big enough that every letter wraps round N at least once, and is not its own partner.' },
    { symbol: m('d', 'd'), meaning: 'The secret power: the key.' },
    { symbol: m('λ', 'lambda'), meaning: ['The smallest number that both ', m('p − 1', 'p minus 1'), ' and ', m('q − 1', 'q minus 1'), ' divide.'] },
    { symbol: m('m, c', 'm and c'), meaning: 'A message as a number, and the number it is sent as. In the lab a is 2, b is 3, and so on up to z, which is 27.' },
    { symbol: m('k', 'k'), meaning: 'Some whole number. Its value does not matter, only that it exists.' },
    { symbol: m('r', 'r'), meaning: 'How many divisions the toy eavesdropper makes each second.', control: 'guesses' },
    { symbol: m('n<sub>real</sub>', 'n real'), meaning: 'The size of a real key in bits, for the meter. Nothing is factored at this size.', control: 'real' },
    { symbol: m('10<sup>x</sup>', '10 to the power x'), meaning: 'The number of processor cores you grant a real attacker. It is an assumption, not a measurement.', control: 'cores' },
  ],

  example: {
    title: 'The textbook key: p = 61 and q = 53',
    steps: [
      ['Take ', m('p = 61', 'p equals 61'), ' and ', m('q = 53', 'q equals 53'), '. Then ', m('N = 61 · 53 = 3233', 'N equals 61 times 53, which is 3233'), '.'],
      [m('p − 1 = 60', 'p minus 1 is 60'), ' and ', m('q − 1 = 52', 'q minus 1 is 52'), '. The smallest number both divide is ', m('λ = 780', 'lambda equals 780'), '. Their product is ', m('φ = 3120', 'phi equals 3120'), '.'],
      ['Choose ', m('e = 17', 'e equals 17'), ', which shares no factor with 780.'],
      ['Working with λ, as today’s standard does: ', m('17 · 413 = 7021 = 9 · 780 + 1', '17 times 413 is 7021, which is 9 times 780 plus 1'), ', so ', m('d = 413', 'd equals 413'), '.'],
      ['Working with φ, as the 1978 paper did: ', m('17 · 2753 = 46801 = 15 · 3120 + 1', '17 times 2753 is 46801, which is 15 times 3120 plus 1'), ', so ', m('d = 2753', 'd equals 2753'), '. The two keys differ by a multiple of λ: ', m('2753 = 413 + 3 · 780', '2753 equals 413 plus 3 times 780'), '.'],
      ['Encrypt the number 65: ', m('65<sup>17</sup> mod 3233 = 2790', '65 to the power 17, mod 3233, is 2790'), '.'],
      ['Decrypt with either key: ', m('2790<sup>413</sup> mod 3233 = 65', '2790 to the power 413, mod 3233, is 65'), ' and ', m('2790<sup>2753</sup> mod 3233 = 65', '2790 to the power 2753, mod 3233, is 65'), '.'],
      ['A smaller one to follow by hand: ', m('p = 3, q = 11, N = 33, e = 3, d = 7', 'p is 3, q is 11, N is 33, e is 3 and d is 7'), '. The number 4 becomes ', m('4<sup>3</sup> = 64 ≡ 31 (mod 33)', '4 cubed is 64, which is 31 mod 33'), '. Now 31 is the same as −2, and ', m('(−2)<sup>7</sup> = −128 ≡ 4 (mod 33)', 'minus 2 to the power 7 is minus 128, which is 4 mod 33'), ': back where it started.'],
    ],
    result: ['Both private keys undo the encryption, for 65 and for every other number below 3233, including the 113 numbers that share a factor with N. Your browser has just tried all of them.'],
    check() {
      const key = makeKey(61, 53, 17);
      const small = makeKey(3, 11, 3);
      if (!key.ok || !small.ok) return { ok: false, detail: `the keys were refused: ${key.reason ?? small.reason}` };
      const sent = encrypt(65, key);
      const exact = Number((65n ** 17n) % 3233n);
      let both = 0;
      let shared = 0;
      for (let message = 0; message < key.n; message++) {
        const c = modPow(message, 17, key.n);
        if (modPow(c, 413, key.n) === message && modPow(c, 2753, key.n) === message) both++;
        if (message % 61 === 0 || message % 53 === 0) shared++;
      }
      let smallBack = 0;
      for (let message = 0; message < small.n; message++) if (decrypt(encrypt(message, small), small) === message) smallBack++;
      const search = trialDivision(key.n);
      let still = 0;
      for (let message = 0; message < key.n; message++) if (encrypt(message, key) === message) still++;
      // the figures quoted from the scale-up meter
      const years4096 = rsaLog10Seconds(4096, 9) - LOG10_YEAR;
      const speedUp = gpuYearLog10CoreYears();
      const ok = key.n === 3233 && key.lambda === 780 && key.phi === 3120 && key.d === 413 && key.dPhi === 2753
        && 17 * 413 === 9 * 780 + 1 && 17 * 2753 === 15 * 3120 + 1 && 2753 === 413 + 3 * 780
        && sent === 2790 && exact === 2790 && both === 3233 && shared === 113
        && small.n === 33 && small.lambda === 10 && small.d === 7 && smallBack === 33 && encrypt(4, small) === 31 && decrypt(31, small) === 4
        && search.factor === 53 && search.steps === 16 && search.most === 16
        && still === fixedPointCount(key) && still >= 9
        && years4096 > 17.6 && years4096 < 17.85
        && describeDuration(rsaLog10Seconds(4096, 9)).endsWith('× 10¹⁷ years')
        && rsaLog10CoreYears(RSA_GPU_RECORD.bits) > 4 && rsaLog10CoreYears(RSA_GPU_RECORD.bits) < 4.5 && speedUp > 2.5 && speedUp < 3;
      return {
        ok,
        detail: `N = ${key.n}, λ = ${key.lambda}, φ = ${key.phi}; d = ${key.d} with λ and ${key.dPhi} with φ; 65 is sent as ${sent}; ${both} of ${key.n} numbers come back under both keys, ${shared} of them sharing a factor with N; all ${smallBack} come back for N = 33; trial division reaches the factor ${search.factor} on division ${search.steps}; ${still} numbers do not move; a 4096-bit key with a billion cores: ${describeDuration(rsaLog10Seconds(4096, 9))}`,
      };
    },
  },

  proof: {
    kind: 'proof',
    title: 'Decrypting always undoes encrypting',
    claim: ['Let p and q be two different primes and ', m('N = p · q', 'N equals p times q'), '. Let e and d be positive whole numbers with ', m('e · d = 1 + k · λ', 'e times d equals 1 plus k times lambda'), ' for some whole number k, where ', m('λ = lcm(p − 1, q − 1)', 'lambda is the least common multiple of p minus 1 and q minus 1'), '. Then ', m('m<sup>e·d</sup> ≡ m (mod N)', 'm to the power e times d is congruent to m, mod N'), ' for every whole number m, including every m that shares a factor with N.'],
    hypotheses: [
      'p and q are prime, and they are different.',
      [m('e · d ≡ 1 (mod λ)', 'e times d is congruent to 1, mod lambda'), ', with λ the least common multiple of ', m('p − 1', 'p minus 1'), ' and ', m('q − 1', 'q minus 1'), '. This is the rule the lab uses. The 1978 paper used ', m('φ = (p − 1)(q − 1)', 'phi equals p minus 1, times q minus 1'), ' in place of λ. Since φ is a multiple of λ, the same proof covers it.'],
      ['Fermat’s little theorem is taken as known: if p is prime and does not divide a, then ', m('a<sup>p − 1</sup> ≡ 1 (mod p)', 'a to the power p minus 1 is congruent to 1, mod p'), '.'],
      'Nothing is assumed about m. It may be 0, or a multiple of p, or a multiple of q.',
    ],
    steps: [
      { title: 'Look at one prime at a time', text: ['Because λ is a multiple of ', m('p − 1', 'p minus 1'), ', there is a whole number j with ', m('e · d = 1 + j · (p − 1)', 'e times d equals 1 plus j times p minus 1'), '. So ', m('m<sup>e·d</sup> = m · (m<sup>p − 1</sup>)<sup>j</sup>', 'm to the power e times d equals m times, m to the power p minus 1, all to the power j'), '.'] },
      { title: 'When p does not divide m', text: ['Fermat’s little theorem gives ', m('m<sup>p − 1</sup> ≡ 1 (mod p)', 'm to the power p minus 1 is congruent to 1, mod p'), ', so ', m('m<sup>e·d</sup> ≡ m · 1<sup>j</sup> = m (mod p)', 'm to the power e times d is congruent to m times 1 to the power j, which is m, mod p'), '.'] },
      { title: 'When p divides m', text: ['Then m leaves remainder 0 on division by p, and so does every positive power of m. The power ', m('e · d', 'e times d'), ' is at least 1, so both sides are 0: ', m('m<sup>e·d</sup> ≡ 0 ≡ m (mod p)', 'm to the power e times d is congruent to 0, which is congruent to m, mod p'), '. Fermat’s theorem is not needed here, and could not be used.'] },
      { title: 'The same for q', text: ['Nothing so far used anything about p except that it is prime and that ', m('p − 1', 'p minus 1'), ' divides λ. Both are true of q as well, so ', m('m<sup>e·d</sup> ≡ m (mod q)', 'm to the power e times d is congruent to m, mod q'), '.'] },
      { title: 'Put the two together', text: ['So p divides ', m('m<sup>e·d</sup> − m', 'm to the power e times d, minus m'), ', and q divides it too. Write the difference as ', m('p · t', 'p times t'), '. The prime q divides ', m('p · t', 'p times t'), ' and is not p, so it divides t. Hence ', m('p · q = N', 'p times q, which is N'), ' divides the difference, which is the claim.'] },
    ],
    conclusion: ['Decryption works for every message, with no exceptions and no luck. The third step is what makes the proof complete: numbers that share a factor with N are covered too. Notice what the proof does not say. It says nothing about how hard it is to find d without knowing p and q.'],
  },

  proved: [
    'Proved above: with a key made as stated, decrypting undoes encrypting for every number from 0 to N − 1.',
    ['Proved by a short calculation: whoever knows p and q can find d. They give λ at once, and Euclid’s algorithm then finds the d with ', m('e · d ≡ 1 (mod λ)', 'e times d congruent to 1, mod lambda'), ' in a number of steps that grows only with the number of digits. That is why factoring N breaks the lock.'],
    ['Proved by counting: every key leaves at least nine numbers where they are. Modulo p the numbers that do not move are 0 and the solutions of ', m('m<sup>e − 1</sup> ≡ 1', 'm to the power e minus 1 congruent to 1'), ', which makes ', m('1 + gcd(e − 1, p − 1)', '1 plus the greatest common divisor of e minus 1 and p minus 1'), ' of them. Both ', m('e − 1', 'e minus 1'), ' and ', m('p − 1', 'p minus 1'), ' are even, so that is at least 3. The same holds for q, and the choices combine: at least ', m('3 · 3 = 9', '3 times 3, which is 9'), '.'],
    'Checked by computer in this site’s tests: for every key the lab can make up to 10 bits, all N messages come back unchanged, the count of numbers that do not move matches the formula, and the eavesdropper’s divisions find the smaller prime on exactly the division predicted.',
  ],
  simulated: [
    'Not proved by anyone: that factoring is hard. No fast method for ordinary computers is known, after decades of public effort. Nobody has proved that none exists.',
    'Not proved either: that reading RSA messages requires factoring N. Factoring is the general attack that is known on a properly made key. There might be another way in.',
    'Textbook RSA, as shown here, is insecure for reasons that have nothing to do with size. The same letter always becomes the same number, so this page’s cipher is a substitution code: anyone can encrypt all 26 letters with the public lock and compare. A small message raised to a small power may never wrap round N, and then an ordinary root undoes it. Real systems first mix the message with random padding, and usually use RSA only to protect a short key for a faster cipher. They use well-tested libraries, never arithmetic written by hand.',
    ['The times on the meter are estimates. They take a factoring run of 2020 (829 bits, about 2,700 core-years) and scale it by the formula for the general number field sieve, which leaves out a term the theory does not pin down and ignores memory. In September 2026 an 896-bit number was factored on graphics processors, reported as about 30 GPU-years, where this scale says about ', m('1.8 × 10<sup>4</sup>', '1.8 times 10 to the power 4'), ' core-years. Hardware moves the figures by powers of ten. It does not change the shape of the curve.'],
    'A published table of comparable strengths rates a 2048-bit RSA key about equal to a 112-bit key of the kind searched in Crack the key, and 3072 bits about equal to 128. The same table no longer approves 1024 bits.',
    'The meter assumes ordinary computers. A large, reliable quantum computer running Shor’s algorithm would factor N in a number of steps that grows only like a power of the number of digits, which would break RSA at every practical size. No such machine has been built. Published estimates of what it would take have fallen: in 2019, 20 million noisy qubits running for 8 hours to factor a 2048-bit number; in 2025, from one of the same authors, fewer than a million running for under a week. Standards for replacement methods that do not rest on factoring were approved in the United States in August 2024 (FIPS 203, 204 and 205).',
  ],

  prerequisites: [
    'Prime numbers, and what it means for one number to divide another.',
    'Remainders: clock arithmetic, where numbers wrap round after N.',
    'Powers. For the proof, Fermat’s little theorem, which is stated where it is used.',
  ],

  related: [
    { lab: 'crack-the-key', why: 'There the thief tries every key, and each bit doubles the work. Here nobody tries keys: the attack is on the arithmetic, which is why RSA keys must be so much longer.' },
    { lab: 'recurrences', why: 'Fibonacci numbers taken as remainders also go round a ring and come back to the start. Remainders are the common thread.' },
  ],

  application: {
    kind: 'documented',
    text: 'RSA is specified for real use in the PKCS #1 standard. The arithmetic there is what this lab shows, with d defined through λ as here. The standard then wraps it in schemes that mix random bytes into every message, called OAEP for encryption and PSS for signatures, and says the bare operations are not meant to give security on their own.',
    source: 2,
  },

  sources: [
    { authors: 'R. L. Rivest, A. Shamir and L. Adleman', year: 1978, title: 'A method for obtaining digital signatures and public-key cryptosystems', where: 'Communications of the ACM 21(2), 120–126', url: 'https://doi.org/10.1145/359340.359342' },
    { authors: 'K. Moriarty, B. Kaliski, J. Jonsson and A. Rusch', year: 2016, title: 'PKCS #1: RSA Cryptography Specifications Version 2.2 (RFC 8017)', where: 'Internet Engineering Task Force', url: 'https://www.rfc-editor.org/rfc/rfc8017' },
    { authors: 'F. Boudot, P. Gaudry, A. Guillevic, N. Heninger, E. Thomé and P. Zimmermann', year: 2020, title: 'Comparing the difficulty of factorization and discrete logarithm: a 240-digit experiment', where: 'Advances in Cryptology, CRYPTO 2020. Its last page reports the 829-bit factorisation', url: 'https://arxiv.org/abs/2006.06197' },
    { authors: 'S. A. Weis', year: 2026, title: 'RSA-896', where: 'The author’s website, September 2026', url: 'https://saweis.net/posts/rsa-896.html' },
    { authors: 'A. K. Lenstra and H. W. Lenstra, Jr. (editors)', year: 1993, title: 'The Development of the Number Field Sieve', where: 'Lecture Notes in Mathematics 1554, Springer' },
    { authors: 'E. Barker', year: 2020, title: 'Recommendation for Key Management: Part 1, General (SP 800-57 Part 1, Revision 5)', where: 'NIST. Table 2 gives the comparable strengths', url: 'https://doi.org/10.6028/NIST.SP.800-57pt1r5' },
    { authors: 'P. W. Shor', year: 1997, title: 'Polynomial-time algorithms for prime factorization and discrete logarithms on a quantum computer', where: 'SIAM Journal on Computing 26(5), 1484–1509', url: 'https://doi.org/10.1137/S0097539795293172' },
    { authors: 'C. Gidney', year: 2025, title: 'How to factor 2048 bit RSA integers with less than a million noisy qubits', where: 'arXiv:2505.15917', url: 'https://arxiv.org/abs/2505.15917' },
    { authors: 'National Institute of Standards and Technology', year: 2024, title: 'Post-Quantum Cryptography FIPS Approved', where: 'NIST Computer Security Resource Center, 13 August 2024', url: 'https://csrc.nist.gov/news/2024/postquantum-cryptography-fips-approved' },
  ],
};
