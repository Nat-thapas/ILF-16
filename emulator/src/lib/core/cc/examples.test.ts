// The C examples: each must compile cleanly, and draw exactly what the assembly example of
// the same name draws. The examples in SINGLE_LANGUAGE are written in one language only.

import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { assemble } from '../assembler';
import { Cpu } from '../cpu';
import { buildC } from './index';

const examples = resolve(import.meta.dirname, '../../../../../examples');
/** Examples that exist in one language only, so have no twin to be compared with. */
const SINGLE_LANGUAGE = new Set(['memtest', 'demo', 'platformer']);
const read = (name: string) => readFileSync(resolve(examples, name), 'utf-8');

function load(name: string): Cpu {
	const result = name.endsWith('.c') ? buildC(read(name)) : assemble(read(name));
	expect(result.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
	const cpu = new Cpu();
	cpu.load(result.program!);
	return cpu;
}

/** Run until `done` says so, looking every few instructions. */
function runUntil(cpu: Cpu, done: (cpu: Cpu) => boolean, limit = 400_000_000): void {
	while (!done(cpu) && !cpu.halted) {
		if (cpu.instructions > limit) throw new Error('The program did not get there');
		cpu.run(Infinity, 4, Infinity);
	}
}

/** Number of STL 0xFFFF instructions executed: everything else takes 4 clocks. */
const stalls = (cpu: Cpu) => (cpu.clocks - 4 * cpu.instructions) / 0xffff;

/**
 * Where to stop each pair of programs to compare them. The animated ones pace themselves with
 * a fixed number of stalls per frame, and draw nothing straight after the last of them, so
 * "after so many stalls" is the same moment in both versions.
 */
const STOP: Record<string, (cpu: Cpu) => boolean> = {
	mandelbrot: () => false, // runs until it halts
	'mandelbrot-zoom': (cpu) => cpu.outputs[0] === 3,
	fire: (cpu) => stalls(cpu) >= 12 * 15,
	'game-of-life': (cpu) => stalls(cpu) >= 30 * 8,
	cube: (cpu) => stalls(cpu) >= 20 * 40,
	raycaster: (cpu) => stalls(cpu) >= 14 * 3,
	snake: (cpu) => stalls(cpu) >= 60 * 12,
	blocks: (cpu) => stalls(cpu) >= 16 * 500,
	numbers: (cpu) => stalls(cpu) >= 150 * 12,
	'bad-apple': (cpu) => stalls(cpu) >= 320 * 3
};

describe('C examples', () => {
	const names = readdirSync(examples)
		.filter((name) => name.endsWith('.c'))
		.map((name) => name.slice(0, -2));
	const report: string[] = [];

	it('there is a C version of every assembly example', () => {
		const asm = readdirSync(examples)
			.filter((name) => name.endsWith('.asm'))
			.map((name) => name.slice(0, -4));
		const paired = (list: string[]) => list.filter((name) => !SINGLE_LANGUAGE.has(name)).sort();
		expect(paired(names)).toEqual(paired(asm));
	});

	for (const name of names) {
		it(`${name}.c compiles without errors or warnings`, () => {
			expect(buildC(read(`${name}.c`)).diagnostics).toEqual([]);
		});

		const stop = STOP[name];
		if (!stop) continue;
		it(`${name}.c draws what ${name}.asm draws`, { timeout: 120_000 }, () => {
			const c = load(`${name}.c`);
			const asm = load(`${name}.asm`);
			runUntil(c, stop);
			runUntil(asm, stop);
			expect(Array.from(c.outputs)).toEqual(Array.from(asm.outputs));
			// compared as text, which fails with a short message instead of 65536 numbers
			const picture = (cpu: Cpu) => Array.from(cpu.vram, (v) => v.toString(16)).join('');
			expect(picture(c) === picture(asm)).toBe(true);
			const ratio = c.instructions / asm.instructions;
			report.push(
				`${name.padEnd(16)} asm ${String(asm.instructions).padStart(10)}  C ${String(c.instructions).padStart(10)}  x${ratio.toFixed(2)}` +
					`   ROM asm ${asm.program!.rom.length} C ${c.program!.rom.length}`
			);
			// the compiled code should stay within reach of the hand-written assembly
			expect(ratio).toBeLessThan(2);
		});
	}

	it('writes the comparison when asked to', () => {
		if (process.env.CC_REPORT) writeFileSync(process.env.CC_REPORT, report.join('\n') + '\n');
	});
});

describe('C-only examples', () => {
	/** Run in small steps, calling `each` in between, until `done` says so. */
	function runWhile(cpu: Cpu, done: () => boolean, each = () => {}, limit = 600_000_000): void {
		while (!done()) {
			if (cpu.instructions > limit) throw new Error('The program did not get there');
			expect(cpu.halted).toBe(false);
			cpu.run(Infinity, 500, Infinity);
			each();
		}
	}
	const drawn = (cpu: Cpu) => cpu.vram.reduce((n, c) => n + (c ? 1 : 0), 0);

	it('demo plays every part in turn and starts again', { timeout: 300_000 }, () => {
		const cpu = load('demo.c');
		const parts: number[] = [];
		const pictures: number[] = [];
		runWhile(
			cpu,
			() => parts.length > 8,
			() => {
				const part = cpu.outputs[1];
				if (part && part !== parts[parts.length - 1]) {
					// how much of the screen the previous part left lit
					if (parts.length) pictures.push(drawn(cpu));
					parts.push(part);
				}
			}
		);
		expect(parts).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 1]);
		for (const lit of pictures) expect(lit).toBeGreaterThan(400); // the torus is the sparsest: 512 points
		// the stack never ran into the globals, which fill most of the RAM
		expect(cpu.regs[15]).toBeGreaterThan(8000);
	});

	it('platformer starts on A and loses a life to a slime', { timeout: 300_000 }, () => {
		const cpu = load('platformer.c');
		const frame = () => cpu.outputs[0];
		runWhile(cpu, () => frame() >= 5);
		expect(cpu.outputs[1]).toBe(0); // title screen
		cpu.inputs[0] = 0x1000; // A: start
		runWhile(cpu, () => cpu.outputs[1] === 1);
		cpu.inputs[0] = 0;
		const start = frame();
		runWhile(cpu, () => frame() >= start + 20);
		expect(cpu.outputs[2]).toBe(3); // lives
		expect(cpu.outputs[3]).toBe(3); // gems in level 1
		expect(cpu.vram[(16 + 13 * 16 + 8) * 256 + 14 * 16 + 8]).toBe(4); // the door, bottom right
		// standing still, the player stays still: no walking legs
		const sprite = () => Array.from({ length: 16 }, (_, y) => Array.from(cpu.vram.slice((224 + y) * 256 + 16, (224 + y) * 256 + 32)).join('')).join('/');
		const standing = sprite();
		for (let i = 1; i <= 30; i++) {
			const at = frame();
			runWhile(cpu, () => frame() > at);
			expect(sprite(), `frame ${i}`).toBe(standing);
		}
		// walk right along the floor into the slime
		cpu.inputs[0] = 0x0008;
		runWhile(cpu, () => cpu.outputs[2] === 2, () => {}, cpu.instructions + 50_000_000);
		cpu.inputs[0] = 0;
		expect(cpu.outputs[1]).toBe(1);
	});
});
