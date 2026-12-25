/** comments.js — komentari na opsege linija. Nastavnik dodaje/menja/briše, student samo čita. */
(function () {
    'use strict';
    const VK = (window.VimKod = window.VimKod || {});

    const TEACHER_DIR = /^(.*[\\/]resenja[\\/]termin-\d+[\\/]grupa-\d+[\\/][^\\/]+)[\\/]/;
    const STUDENT_DIR = /^(.*[\\/]moja-resenja[\\/]predato-(\d+))[\\/]/;

    VK.CommentsView = class CommentsView {
        constructor({ monaco, editor, documents, login, api }) {
            Object.assign(this, { editor, documents, login, files: api, api: api.comments });
            const $ = VK.$;
            this.dialog = $('comment-dialog');
            this.text = $('c-text');
            this.canAdd = editor.createContextKey('vkCanComment', false);

            editor.addAction({
                id: 'vimkod.comment.add',
                label: 'Dodaj komentar',
                precondition: 'vkCanComment',
                contextMenuGroupId: 'navigation',
                contextMenuOrder: 0,
                run: () => this._new(),
            });

            documents.on('activated', (doc) => this.load(doc));
            // Levi klik bez selekcije na obojenoj liniji otvara komentar.
            editor.onMouseUp((e) => {
                const line = e.target.position?.lineNumber;
                const text = [monaco.editor.MouseTargetType.CONTENT_TEXT, monaco.editor.MouseTargetType.CONTENT_EMPTY];
                if (!e.event.leftButton || !line || !text.includes(e.target.type) || !editor.getSelection().isEmpty()) return;
                const hit = this._at(line);
                if (hit) this._show(hit);
            });

            $('c-close').addEventListener('click', () => this.dialog.close());
            $('c-delete').addEventListener('click', () => this._submit(() => this.api.remove(this.target.id)));
            $('c-form').addEventListener('submit', (e) => {
                e.preventDefault();
                const tekst = this.text.value.trim();
                if (this.text.readOnly || !tekst) return;
                const t = this.target;
                this._submit(() => (t.id ? this.api.update(t.id, tekst) : this.api.add({ ...t, tekst })));
            });
        }

        /** Kom rešenju pripada otvoreni fajl (null = nijednom). */
        async _context(doc) {
            const role = this.login.user?.uloga;
            if (!doc?.path || !role) return null;
            const match = (role === 'NASTAVNIK' ? TEACHER_DIR : STUDENT_DIR).exec(doc.path);
            if (!match) return null;
            const path = doc.path.slice(match[1].length + 1).replace(/\\/g, '/');
            if (role === 'STUDENT') return { path, predatiId: match[2], student: true };
            try {
                const meta = JSON.parse(await this.files.readFile(VK.joinPath(match[1], '.vimkod-resenje.json')));
                return { path, predatiId: meta.predatiId };
            } catch {
                return null;
            }
        }

        async load(doc = this.documents.active) {
            this.canAdd.set(false);
            if (!doc) return;
            const request = (doc.commentRequest = (doc.commentRequest || 0) + 1);
            const ctx = await this._context(doc);
            let list = [];
            if (ctx) {
                try {
                    list = ctx.student ? await this.api.mine(ctx.predatiId) : await this.api.list(ctx.predatiId);
                } catch (err) {
                    VK.toast(`Komentari nisu učitani: ${VK.errorMessage(err)}`, 'warning');
                }
            }
            if (doc.model.isDisposed() || request !== doc.commentRequest) return;
            list = list.filter((c) => c.path === ctx.path);
            const ids = doc.model.deltaDecorations(
                (doc.comments || []).map((c) => c.decoration),
                list.map((c) => ({
                    range: doc.model.validateRange({ startLineNumber: c.pocetniRed, startColumn: 1, endLineNumber: c.krajnjiRed, endColumn: 1 }),
                    options: { isWholeLine: true, className: 'comment-line' },
                })),
            );
            doc.comments = list.map((c, i) => ({ ...c, decoration: ids[i] }));
            if (doc === this.documents.active) {
                this.context = ctx;
                this.canAdd.set(!!ctx && !ctx.student);
            }
        }

        /** Najuži komentar koji pokriva liniju (ako se komentari preklapaju). */
        _at(line) {
            const doc = this.documents.active;
            return (doc?.comments || [])
                .map((c) => ({ c, r: doc.model.getDecorationRange(c.decoration) }))
                .filter(({ r }) => r && r.startLineNumber <= line && line <= r.endLineNumber)
                .sort((a, b) => a.r.endLineNumber - a.r.startLineNumber - (b.r.endLineNumber - b.r.startLineNumber))[0]?.c;
        }

        _new() {
            if (!this.context?.predatiId) return;
            const s = this.editor.getSelection();
            // Selekcija do početka sledećeg reda ne uključuje taj red.
            const end = s.endColumn === 1 && s.endLineNumber > s.startLineNumber ? s.endLineNumber - 1 : s.endLineNumber;
            const { predatiId, path } = this.context;
            this._show({ predatiId, path, pocetniRed: s.startLineNumber, krajnjiRed: end });
        }

        _show(comment) {
            const teacher = this.login.user?.uloga === 'NASTAVNIK';
            this.target = comment;
            VK.$('c-title').textContent = `Komentar, linije ${comment.pocetniRed}–${comment.krajnjiRed}`;
            this.text.value = comment.komentar ?? comment.tekst ?? '';
            this.text.readOnly = !teacher;
            VK.$('c-save').hidden = !teacher;
            VK.$('c-delete').hidden = !teacher || !comment.id;
            VK.$('c-message').textContent = '';
            this.dialog.showModal();
        }

        async _submit(action) {
            try {
                await action();
                this.dialog.close();
                await this.load();
            } catch (err) {
                VK.$('c-message').textContent = VK.errorMessage(err);
            }
        }
    };
})();