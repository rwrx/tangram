import * as chai from 'chai';
let assert = chai.assert;

let nycLatLng = { lng: -73.97229909896852, lat: 40.76456761707639, zoom: 17 };
let midtownTile = { x: 38603, y: 49255, z: 17 };

describe('TileManager', function () {

    let scene, view, tile_manager;

    beforeEach(() => {
        scene = makeScene({});
        view = scene.view;
        tile_manager = scene.tile_manager;
        sinon.stub(view, 'findVisibleTileCoordinates').returns([]);
        view.setView(nycLatLng);
    });

    afterEach(() => {
        scene = null;
    });

    describe('.updateLabels()', () => {

        beforeEach(() => scene.load());

        it('finishes a label pass whose scene was destroyed meanwhile', async () => {
            // A built tile without labels, the pass has nothing to place
            tile_manager.renderable_tiles = [{
                key: 'k', valid: true, built: true, build_id: 1, meshes: {}, pending_label_meshes: {},
                coords: midtownTile, style_z: midtownTile.z, isProxy: () => false, swapPendingLabels: () => {},
                min: { x: 0, y: 0 }, span: { x: 256, y: 256 }
            }];
            tile_manager.collision.zoom = null;

            const pass = tile_manager.updateLabels();
            tile_manager.destroy();
            const results = await pass;

            assert.isOk(results);
            assert.isNull(tile_manager.collision.task);
        });

        it('collides new labels once: showing them after the pass starts no other pass', async () => {
            const mesh = { created_at: 1, labels: {} };
            const tile = {
                key: 'k', valid: true, built: true, build_id: 1, meshes: {}, pending_label_meshes: { text: [mesh] },
                coords: midtownTile, style_z: midtownTile.z, isProxy: () => false,
                swapPendingLabels () {
                    Object.assign(this.meshes, this.pending_label_meshes);
                    this.pending_label_meshes = null;
                },
                min: { x: 0, y: 0 }, span: { x: 256, y: 256 }
            };
            sinon.stub(tile_manager, 'updateTileStates');
            tile_manager.renderable_tiles = [tile];
            tile_manager.collision.zoom = null;

            await tile_manager.updateLabels();
            assert.deepEqual(tile.meshes, { text: [mesh] });

            tile_manager.collision.next_at = 0;
            tile_manager.updateLabels();
            assert.isNull(tile_manager.collision.task);

            // A new mesh is collided, after the pause
            tile.pending_label_meshes = { points: [{ created_at: 2, labels: {} }] };
            tile_manager.collision.next_at = performance.now() + 10000;
            tile_manager.updateLabels();
            assert.isNull(tile_manager.collision.task);
            assert.isTrue(tile_manager.collision.deferred);
            tile_manager.updateDeferredLabels();
            assert.isNull(tile_manager.collision.task);

            tile_manager.collision.next_at = 0;
            tile_manager.updateDeferredLabels();
            assert.isNotNull(tile_manager.collision.task);
            await tile_manager.collision.task.promise;
            assert.property(tile.meshes, 'points');
        });

        describe('while the user moves the view', () => {

            beforeEach(() => {
                // A built tile without labels, the pass has nothing to place
                tile_manager.renderable_tiles = [{
                    key: 'k', valid: true, built: true, build_id: 1, meshes: {}, pending_label_meshes: {},
                    coords: midtownTile, style_z: midtownTile.z, isProxy: () => false, swapPendingLabels: () => {},
                    min: { x: 0, y: 0 }, span: { x: 256, y: 256 }
                }];
                view.markUserInput(10000);
            });

            it('waits until the user stops, then collides the labels', async () => {
                tile_manager.collision.zoom = null;

                tile_manager.updateLabels();
                assert.isTrue(tile_manager.collision.deferred);
                assert.isNull(tile_manager.collision.zoom);

                // Not while the user still moves the view
                tile_manager.updateDeferredLabels();
                assert.isNull(tile_manager.collision.zoom);

                view.user_input_until = 0;
                tile_manager.updateDeferredLabels();
                assert.isFalse(tile_manager.collision.deferred);
                assert.equal(tile_manager.collision.zoom, '17.00');
                await tile_manager.collision.task?.promise;
            });

            it('collides the labels of new tiles when panning, not when zooming', async () => {
                tile_manager.collision.zoom = '17.00';
                tile_manager.renderable_tiles[0].pending_label_meshes = { points: [{ created_at: 1, labels: {} }] };

                view.markUserZoom(10000);
                tile_manager.updateLabels();
                assert.isNull(tile_manager.collision.mesh_set);

                view.user_zoom_until = 0;
                tile_manager.collision.next_at_moving = performance.now() + 10000;
                tile_manager.updateDeferredLabels();
                assert.isNull(tile_manager.collision.mesh_set);

                tile_manager.collision.next_at_moving = 0;
                tile_manager.updateDeferredLabels();
                assert.isNotNull(tile_manager.collision.mesh_set);
                assert.isFalse(tile_manager.collision.deferred);
                await tile_manager.collision.task?.promise;
            });

            it('waits when the view was zoomed in', () => {
                tile_manager.collision.zoom = '16.00';

                tile_manager.updateLabels();
                assert.isTrue(tile_manager.collision.deferred);
                assert.equal(tile_manager.collision.zoom, '16.00');
            });

            it('collides the labels when the view was zoomed out, they would pile up', async () => {
                tile_manager.collision.zoom = '18.00';

                tile_manager.updateLabels();
                assert.isFalse(tile_manager.collision.deferred);
                assert.equal(tile_manager.collision.zoom, '17.00');
                await tile_manager.collision.task?.promise;
            });

        });

    });

    describe('.queueCoordinate(coords)', () => {

        let coords = midtownTile;

        beforeEach(() => {
            sinon.spy(tile_manager, 'queueCoordinate');

            return scene.load().then(() => {
                tile_manager.queueCoordinate(coords);
                tile_manager.loadQueuedCoordinates();
            });
        });

    });

    describe('.loadCoordinate(coords)', () => {

        let coords = midtownTile;

        beforeEach(() => {
            return scene.load();
        });

        describe('when the tile manager has not loaded the tile', () => {

            let tile, tiles;

            beforeEach(() => {
                tile_manager.loadCoordinate(coords);
                tiles = tile_manager.tiles;
                tile = tiles[Object.keys(tiles)[0]];
            });

            it('loads and keeps the tile', () => {
                tile_manager.loadCoordinate(coords);
                assert.isTrue(Object.keys(tiles).length === 1);
                assert.isTrue(tile.constructor.name === 'Tile');
            });

        });

        describe('when the tile manager already has the tile', () => {
            let tile, tiles;

            beforeEach(() => {
                tile_manager.loadCoordinate(coords);

                tiles = tile_manager.tiles;
                tile = tiles[Object.keys(tiles)[0]];

                sinon.spy(tile_manager, 'keepTile');
                sinon.spy(tile, 'build');

                tile_manager.loadCoordinate(coords);
            });

            afterEach(() => {
                tile_manager.keepTile.restore();
                tile.build.restore();
            });

            it('does not build the tile', () => {
                assert.isFalse(tile.build.called);
            });

            it('does not keep the tile', () => {
                assert.isFalse(tile_manager.keepTile.called);
            });

        });

    });

});
