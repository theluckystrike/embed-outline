import { Modal, Notice, Setting, type App } from 'obsidian';
import { MAX_DEPTH, brokenAuditMarkdown, brokenEmbedReason, type BrokenEmbedEntry } from './outline';

/** Pro modal: broken-embed audit report across up to 5 levels of nesting with jump-to-note links. */
export class BrokenEmbedAuditModal extends Modal {
	constructor(
		app: App,
		private readonly rootPath: string,
		private readonly entries: readonly BrokenEmbedEntry[],
		private readonly jumpTo: (entry: BrokenEmbedEntry) => Promise<void>,
	) {
		super(app);
	}

	onOpen(): void {
		this.setTitle('Broken embed audit');
		this.modalEl.addClass('embed-outline-audit');
		const count = this.entries.length;
		const summary =
			count === 0
				? `No broken embeds found across up to ${MAX_DEPTH} levels of nesting.`
				: `${count} broken ${count === 1 ? 'embed' : 'embeds'} found across up to ${MAX_DEPTH} levels of nesting.`;
		this.contentEl.createEl('p', { cls: 'embed-outline-audit-summary', text: summary });
		if (count === 0) return;

		new Setting(this.contentEl).addButton((btn) =>
			btn.setButtonText('Copy report as Markdown').onClick(async () => {
				try {
					await navigator.clipboard.writeText(brokenAuditMarkdown(this.rootPath, this.entries));
					new Notice(`Copied broken embed report (${count} ${count === 1 ? 'issue' : 'issues'}).`);
				} catch {
					new Notice('Could not write to the clipboard. Click in the app window and try again.');
				}
			}),
		);

		const list = this.contentEl.createDiv({ cls: 'embed-outline-audit-list' });
		for (const entry of this.entries) {
			const row = list.createDiv({ cls: 'embed-outline-audit-row' });
			const head = row.createDiv({ cls: 'embed-outline-audit-head' });
			head.createSpan({ cls: 'embed-outline-audit-reason', text: brokenEmbedReason(entry) });
			head.createEl('code', { cls: 'embed-outline-audit-link', text: `![[${entry.link}]]` });
			const meta = row.createDiv({ cls: 'embed-outline-audit-meta' });
			meta.createSpan({ cls: 'embed-outline-audit-trail', text: `Level ${entry.depth}: ${entry.trail.join(' > ')}` });
			const jump = meta.createEl('a', {
				cls: 'embed-outline-audit-jump',
				text: `Open ${entry.sourcePath}:${entry.line + 1}`,
				href: '#',
				attr: { 'aria-label': `Open ${entry.sourcePath} at line ${entry.line + 1}` },
			});
			jump.addEventListener('click', (evt) => {
				evt.preventDefault();
				this.close();
				void this.jumpTo(entry);
			});
		}
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
