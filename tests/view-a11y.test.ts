import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from 'obsidian-test-mocks/obsidian';
import { BrokenEmbedAuditModal } from '../src/audit-modal';
import { buildOutline } from '../src/outline';
import { resetPro } from '../src/pro';
import { EmbedOutlineView } from '../src/view';
import { FREE } from './sample-expect';
import { fakeSource } from './scan';
import type EmbedOutlinePlugin from '../src/main';

afterEach(() => {
	resetPro();
	document.body.empty();
});

const files = {
	'Book.md': '# Book\n![[Chapter]]\n# Other\n',
	'Chapter.md': '# Chapter\n## The ferry\n## Night watch\n',
};

describe('EmbedOutlineView accessibility and keyboard folding', () => {
	function setup() {
		const app = App.createConfigured__({ files });
		const plugin = { jump: vi.fn(), copyOutline: vi.fn(), scheduleRefresh: vi.fn(), auditBrokenEmbeds: vi.fn() };
		const view = new EmbedOutlineView(app.workspace.getLeaf(false) as never, plugin as unknown as EmbedOutlinePlugin);
		document.body.appendChild(view.contentEl);
		view.show(buildOutline('Book.md', fakeSource(files), FREE));
		const texts = () => Array.from(view.contentEl.querySelectorAll('.embed-outline-text')).map((el) => el.textContent);
		return { view, plugin, texts };
	}

	it('exposes role="button" and dynamic Collapse/Expand aria-labels on fold toggles', () => {
		const { view } = setup();
		const toggle = view.contentEl.querySelector<HTMLElement>('.embed-outline-fold[role="button"]');
		expect(toggle).not.toBeNull();
		expect(toggle?.getAttribute('aria-label')).toBe('Collapse Book');

		toggle!.click();
		const collapsedToggle = view.contentEl.querySelector<HTMLElement>('.embed-outline-fold[role="button"]');
		expect(collapsedToggle?.getAttribute('aria-label')).toBe('Expand Book');
	});

	it('collapses with ArrowLeft and expands with ArrowRight on treeitem rows', () => {
		const { view, texts } = setup();
		expect(texts()).toHaveLength(6);

		const firstRow = () => view.contentEl.querySelector<HTMLElement>('.embed-outline-row')!;
		firstRow().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
		expect(texts()).toEqual(['Book', 'Other']);

		firstRow().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
		expect(texts()).toHaveLength(6);
	});

	it('updates aria-pressed on the Fold all toggle button', () => {
		const { view } = setup();
		const foldBtn = () => view.contentEl.querySelector<HTMLButtonElement>('[aria-label="Fold all"]')!;
		expect(foldBtn().getAttribute('aria-pressed')).toBe('false');

		foldBtn().click();
		expect(foldBtn().getAttribute('aria-pressed')).toBe('true');

		foldBtn().click();
		expect(foldBtn().getAttribute('aria-pressed')).toBe('false');
	});

	it('adds an accessible aria-label to jump links in BrokenEmbedAuditModal', () => {
		const app = App.createConfigured__({ files });
		const modal = new BrokenEmbedAuditModal(
			app as never,
			'Book.md',
			[
				{
					kind: 'broken',
					link: 'Missing',
					missing: 'note',
					sourcePath: 'Book.md',
					line: 4,
					rootLine: 4,
					depth: 1,
					trail: ['Book'],
				},
			],
			vi.fn().mockResolvedValue(undefined),
		);
		modal.onOpen();
		const jump = modal.contentEl.querySelector<HTMLAnchorElement>('a.embed-outline-audit-jump');
		expect(jump?.getAttribute('aria-label')).toBe('Open Book.md at line 5');
	});
});
