import * as chai from 'chai';
let assert = chai.assert;

import Collision from '../src/labels/collision';
import Label from '../src/labels/label';
import OBB from '../src/utils/obb';

// Labels at random (but always the same) places of a tile whose top left corner is at 0, 0, y goes up like in mercator
function makeLabels (tile_rows) {
    let seed = 1;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const labels = [];
    for (let i = 0; i < 400; i++) {
        // Straight and rotated labels, and curved ones of several boxes
        const angle = i % 3 === 0 ? random() * Math.PI : 0;
        const x = random() * 512, y = -random() * 512 * tile_rows;
        const obbs = Array.from({ length: i % 5 === 0 ? 3 : 1 }, (_, s) => new OBB(x + s * 20, y + s * 6, angle, 10 + random() * 60, 12));
        const label = { id: i, position: [x, y], placed: null, layout: { collide: true, priority: i % 4 } };
        if (obbs.length > 1) {
            label.obbs = obbs;
            label.aabbs = obbs.map(o => o.getExtent());
        }
        else {
            label.obb = obbs[0];
            label.aabb = obbs[0].getExtent();
        }
        label.discard = (bboxes, exclude) => obbs.some(obb => Label.prototype.occluded.call({ obb, aabb: obb.getExtent() }, bboxes, exclude));
        labels.push({ label });
    }
    return labels;
}

async function shownLabels (tile_rows, grid) {
    Collision.startTile('test', { apply_repeat_groups: false, return_hidden: true });
    Collision.addStyle('test', 'test');
    Collision.initGrid(grid);
    const labels = await Collision.collide(makeLabels(tile_rows), 'test', 'test');
    Collision.initGrid();
    return labels.filter(l => l.show).map(l => l.label.id);
}

describe('CollisionGrid', () => {

    [1, 3].forEach(tile_rows => {
        [1, 2, 12].forEach(divs => {
            it(`shows the same labels as without a grid (${tile_rows} rows of tiles, ${divs} divisions)`, async () => {
                const expected = await shownLabels(tile_rows);
                assert.isAbove(expected.length, 20);
                assert.isBelow(expected.length, 380);
                assert.deepEqual(await shownLabels(tile_rows, { anchor: { x: 0, y: 0 }, span: 512 / divs }), expected);
            });
        });
    });

});
