// jsdom implementiert window.scrollBy nicht (loggt "Not implemented").
// Das WineDetailPanel scrollt sich beim Öffnen selbst in den Viewport; in Tests ist das ein No-op.
window.scrollBy = () => undefined;
