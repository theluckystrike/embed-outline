import { afterEach, describe, expect, it, vi } from 'vitest';
import { App, MarkdownView, TFile } from 'obsidian-test-mocks/obsidian';
import EmbedOutlinePlugin from '../src/main';
import { buildOutline } from '../src/outline';
import { resetPro } from '../src/pro';
import { EmbedOutlineView } from '../src/view';
import { FREE } from './sample-expect';
import { fakeSource } from './scan';
import manifest from '../manifest.json';

afterEach(() => {
	resetPro();
	document.body.empty();
});

const files = {
	'Book.md': '# Book\n![[Chapter]]\n',
	'Chapter.md': '# Chapter\n## Scene one\n',
	'Other.md': '# Other\n',
};

describe('EmbedOutlineView pin button', () => {
	it('renders accessible pin button state and updates stats when pinned', () => {
		const app = App.createConfigured__({ files });
		let pinned = false;
		const plugin = {
			jump: vi.fn(),
			copyOutline: vi.fn(),
			scheduleRefresh: vi.fn(),
			auditBrokenEmbeds: vi.fn(),
			isPinned: () => pinned,
			togglePin: vi.fn(() => {
				pinned = !pinned;
				view.setPinned();
				return pinned;
			}),
		};
		const view = new EmbedOutlineView(app.workspace.getLeaf(false) as never, plugin as unknown as EmbedOutlinePlugin);
		document.body.appendChild(view.contentEl);
		view.show(buildOutline('Book.md', fakeSource(files), FREE));

		const pinBtn = () => view.contentEl.querySelector<HTMLButtonElement>('button[data-action="pin-outline"]')!;
		const stats = () => view.contentEl.querySelector('.embed-outline-stats')?.textContent;

		expect(pinBtn()).not.toBeNull();
		expect(pinBtn().getAttribute('aria-label')).toBe('Pin outline to this note');
		expect(pinBtn().getAttribute('aria-pressed')).toBe('false');
		expect(pinBtn().classList.contains('is-active')).toBe(false);
		expect(stats()).toBe('1 embed');

		pinBtn().click();
		expect(plugin.togglePin).toHaveBeenCalledTimes(1);
		expect(pinBtn().getAttribute('aria-label')).toBe('Unpin outline');
		expect(pinBtn().getAttribute('aria-pressed')).toBe('true');
		expect(pinBtn().classList.contains('is-active')).toBe(true);
		expect(stats()).toBe('Pinned, 1 embed');

		pinBtn().click();
		expect(pinBtn().getAttribute('aria-label')).toBe('Pin outline to this note');
		expect(pinBtn().getAttribute('aria-pressed')).toBe('false');
		expect(pinBtn().classList.contains('is-active')).toBe(false);
		expect(stats()).toBe('1 embed');
	});
});

describe('EmbedOutlinePlugin pin workflow', () => {
	function makeMarkdownLeaf(app: ReturnType<typeof App.createConfigured__>, path: string) {
		const leaf = app.workspace.getLeaf('tab');
		const file = app.vault.getFileByPath(path) as TFile;
		const view = new MarkdownView(leaf as never);
		view.file = file as never;
		(leaf as unknown as { view: MarkdownView }).view = view;
		return leaf;
	}

	it('does not pin when no note is active', async () => {
		const app = App.createConfigured__({ files });
		const plugin = new EmbedOutlinePlugin(app as never, manifest as never);
		await plugin.loadSettings();
		expect(plugin.isPinned()).toBe(false);
		expect(plugin.togglePin()).toBe(false);
		expect(plugin.isPinned()).toBe(false);
	});

	it('keeps the pinned root when switching active notes and snaps back on unpin', async () => {
		const app = App.createConfigured__({ files });
		const plugin = new EmbedOutlinePlugin(app as never, manifest as never);
		await plugin.onload();

		const bookLeaf = makeMarkdownLeaf(app, 'Book.md');
		const chapterLeaf = makeMarkdownLeaf(app, 'Chapter.md');

		vi.spyOn(app.workspace, 'getMostRecentLeaf').mockReturnValue(bookLeaf as never);
		app.workspace.trigger('active-leaf-change', bookLeaf as never);
		await plugin.refresh();
		expect(plugin.current()?.path).toBe('Book.md');

		expect(plugin.togglePin()).toBe(true);
		expect(plugin.isPinned()).toBe(true);

		// Switching to Chapter.md while pinned must not change the outline root.
		vi.spyOn(app.workspace, 'getMostRecentLeaf').mockReturnValue(chapterLeaf as never);
		app.workspace.trigger('active-leaf-change', chapterLeaf as never);
		await plugin.refresh();
		expect(plugin.current()?.path).toBe('Book.md');

		// Unpinning immediately switches to the currently active note (Chapter.md).
		expect(plugin.togglePin()).toBe(false);
		expect(plugin.isPinned()).toBe(false);
		await plugin.refresh();
		expect(plugin.current()?.path).toBe('Chapter.md');

		plugin.onunload();
	});

	it('keeps pin across rename and automatically unpins when the pinned note is deleted', async () => {
		const app = App.createConfigured__({ files });
		const plugin = new EmbedOutlinePlugin(app as never, manifest as never);
		await plugin.onload();

		const bookLeaf = makeMarkdownLeaf(app, 'Book.md');
		app.workspace.trigger('active-leaf-change', bookLeaf as never);
		await plugin.refresh();
		expect(plugin.togglePin()).toBe(true);

		// Rename Book.md -> Manuscript.md
		const bookFile = app.vault.getFileByPath('Book.md')!;
		await app.vault.rename(bookFile, 'Manuscript.md');
		expect(plugin.isPinned()).toBe(true);
		await plugin.refresh();
		expect(plugin.current()?.path).toBe('Manuscript.md');

		// Delete Manuscript.md -> automatically unpins
		const renamed = app.vault.getFileByPath('Manuscript.md')!;
		await app.vault.delete(renamed);
		expect(plugin.isPinned()).toBe(false);

		plugin.onunload();
	});

	it('resets pinned state on unload', async () => {
		const app = App.createConfigured__({ files });
		const plugin = new EmbedOutlinePlugin(app as never, manifest as never);
		await plugin.onload();

		const bookLeaf = makeMarkdownLeaf(app, 'Book.md');
		app.workspace.trigger('active-leaf-change', bookLeaf as never);
		expect(plugin.togglePin()).toBe(true);
		expect(plugin.isPinned()).toBe(true);

		plugin.onunload();
		expect(plugin.isPinned()).toBe(false);
	});
});
