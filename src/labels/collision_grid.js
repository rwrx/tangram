export default class CollisionGrid {
    constructor (anchor, span) {
        this.anchor = anchor;
        this.span = span;
        this.cells = {};
    }

    addLabel (label) {
        label.cells = []; // label knows which cells it falls in, with all its boxes (a curved label has several)

        if (label.aabb) {
            this.addLabelBboxes(label, label.aabb);
        }

        if (label.aabbs) {
            label.aabbs.forEach(aabb => this.addLabelBboxes(label, aabb));
        }
    }

    addLabelBboxes (label, aabb) {
        // min/max cells that the label falls into
        // rows go down from the anchor (the top left corner of the tiles), y goes up: the label's top is its max y
        // keep grid coordinates at zero or above so any labels that go "below" the anchor are in the lowest grid cell
        const cell_bounds = [
            Math.max(Math.floor((aabb[0] - this.anchor.x) / this.span), 0),
            Math.max(Math.floor(-(aabb[3] - this.anchor.y) / this.span), 0),
            Math.max(Math.floor((aabb[2] - this.anchor.x) / this.span), 0),
            Math.max(Math.floor(-(aabb[1] - this.anchor.y) / this.span), 0)
        ];

        // initialize each grid cell as necessary, and add to label's list of cells
        for (let gy = cell_bounds[1]; gy <= cell_bounds[3]; gy++) {
            this.cells[gy] = this.cells[gy] || {};
            for (let gx = cell_bounds[0]; gx <= cell_bounds[2]; gx++) {
                this.cells[gy][gx] = this.cells[gy][gx] || { aabb: [], obb: [] };
                const cell = this.cells[gy][gx];
                if (label.cells.indexOf(cell) === -1) {
                    label.cells.push(cell);
                }
            }
        }
    }

}
