(function () {
    const slots = [
        ["slot-activity-bar", "html/activity-bar.html"],
        ["slot-sidebar", "html/sidebar.html"],
        ["slot-workbench", "html/workbench.html"],
        ["slot-panel", "html/panel.html"],
        ["slot-statusbar", "html/statusbar.html"],
        ["slot-dialogs", "html/dialogs.html"],
        ["slot-teacher-dialogs", "html/teacher-dialogs.html"]
    ];

    function loadSync(url) {
        const xhr = new XMLHttpRequest();
        xhr.open("GET", url, false);
        xhr.send(null);
        if (xhr.status !== 200 && xhr.status !== 0) {
            throw new Error(`Neuspešno učitavanje HTML dela: ${url} (${xhr.status})`);
        }
        return xhr.responseText;
    }

    for (const [targetId, url] of slots) {
        const target = document.getElementById(targetId);
        if (!target) {
            throw new Error(`Nedostaje slot u index.html: #${targetId}`);
        }
        target.outerHTML = loadSync(url);
    }
})();