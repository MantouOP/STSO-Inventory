/* Lets a page ask for itself to be drawn again after its own state changes. */
let fn = () => {};
export const setRedraw = (f) => { fn = f; };
export const redraw = () => fn();
