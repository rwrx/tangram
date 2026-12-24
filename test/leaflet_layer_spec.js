import * as chai from 'chai';
import Scene from '../src/scene/scene';
import {leafletLayer, LeafletLayer} from '../src/leaflet_layer';
import sampleScene from './fixtures/sample-scene.json';
let assert = chai.assert;

let map = window.L.map(
    document.createElement('div'),
    { maxZoom: 20, inertia: false, keyboard: false}
);
map.setView([0, 0], 0); // required to put leaflet in a "ready" state, or it will never call the layer's onAdd() method

let makeOne = () => {
    let layer = leafletLayer({
        scene: sampleScene,
        disableRenderLoop: true
    });

    return layer;
};

describe('Leaflet plugin', () => {

    describe('.constructor()', () => {
        let subject;

        beforeEach(() => {
            subject = makeOne();
        });

        afterEach(() => {
            subject.scene.destroy();
        });

        it('returns a new instance', () => {
            assert.instanceOf(subject, LeafletLayer);
        });

        it('wires up the scene', () => {
            assert.instanceOf(subject.scene, Scene);
        });
    });

    describe('.addTo(map)', () => {
        let subject;

        beforeEach(function (done) {
            subject = makeOne();
            sinon.spy(subject, 'getContainer');
            sinon.spy(subject.scene, 'load');

            subject.on('init', () => {
                done();
            });

            subject.addTo(map);
        });


        afterEach(() => {
            subject.remove();
            subject.getContainer.restore();
        });

        it('calls the layer\'s .getContainer() method', () => {
            sinon.assert.called(subject.getContainer);
        });

        it('initializes the scene', () => {
            sinon.assert.called(subject.scene.load);
        });

    });

    describe('.remove()', () => {
        let subject, scene;

        beforeEach((done) => {
            subject = makeOne();
            scene = subject.scene;
            sinon.spy(LeafletLayer.layerBaseClass.prototype, 'onRemove');
            sinon.spy(scene, 'destroy');
            let called = false;

            subject.on('init', () => {
                subject.remove();
            });
            subject.on('remove', () => {
                if (!called) {
                    called = true;
                    done();
                }
            });

            subject.addTo(map);
        });

        afterEach(() => {
            LeafletLayer.layerBaseClass.prototype.onRemove.restore();
        });

        it('calls the .super', () => {
            sinon.assert.called(LeafletLayer.layerBaseClass.prototype.onRemove);
        });

        it('destroys the scene', () => {
            sinon.assert.called(scene.destroy);
            assert.isNull(subject.scene);
        });
    });

    describe('moving the map', () => {
        let subject;

        beforeEach((done) => {
            subject = makeOne();
            subject.on('init', () => done());
            subject.addTo(map);
        });

        afterEach(() => {
            subject.remove();
        });

        it('is user input while pinching, so heavy tasks wait until the gesture ends', () => {
            subject.scene.view.user_input_until = 0;
            map.fire('move', { pinch: true });
            assert.isTrue(subject.scene.view.isUserInputActive());
            assert.isTrue(subject.scene.view.isUserZooming());
            // Long enough for a busy phone's frames between two touch moves
            assert.isAtLeast(subject.scene.view.user_input_until - Date.now(), 150);
        });

        it('is user input while dragging', () => {
            subject.scene.view.user_input_until = 0;
            map.fire('drag');
            assert.isTrue(subject.scene.view.isUserInputActive());
            assert.isFalse(subject.scene.view.isUserZooming());
        });

        it('is no user input when the app moves the map', () => {
            subject.scene.view.user_input_until = 0;
            map.fire('move');
            assert.isFalse(subject.scene.view.isUserInputActive());
        });
    });

    describe('zooming to another place with an animation', () => {
        let subject, sizedMap, container;

        beforeEach((done) => {
            // The zoom is animated only on a map with a size
            container = document.createElement('div');
            container.style.width = '400px';
            container.style.height = '400px';
            document.body.appendChild(container);
            sizedMap = window.L.map(container, { maxZoom: 20 });
            sizedMap.setView([0, 0], 10);
            subject = makeOne();
            subject.on('init', () => done());
            subject.addTo(sizedMap);
        });

        afterEach(() => {
            subject.remove();
            sizedMap.remove();
            container.remove();
        });

        it('leaves the markers in their places', (done) => {
            // Off the center, the animation zooms around another point
            let place = sizedMap.containerPointToLatLng([300, 120]);
            let marker = window.L.marker(place).addTo(sizedMap);

            sizedMap.setView(place, 12, { animate: true });

            // Tangram's animation ends with a 'zoomend', Leaflet's zoom ends 250 ms after its start (and can move the view)
            setTimeout(() => {
                assert.isFalse(sizedMap._animatingZoom);
                assert.equal(sizedMap.getZoom(), 12);
                let markerPoint = window.L.DomUtil.getPosition(marker._icon);
                let placePoint = sizedMap.latLngToLayerPoint(place).round();
                assert.closeTo(markerPoint.x, placePoint.x, 1);
                assert.closeTo(markerPoint.y, placePoint.y, 1);
                done();
            }, 500);
        });

        it('leaves the markers in their places when the map is panned meanwhile', (done) => {
            let place = sizedMap.containerPointToLatLng([300, 120]);
            let marker = window.L.marker(place).addTo(sizedMap);

            sizedMap.setView(place, 12, { animate: true });
            // E.g. a popup opened meanwhile, panned into the view
            window.L.Util.requestAnimFrame(() => sizedMap.panBy([30, -40]));

            setTimeout(() => {
                assert.isFalse(sizedMap._animatingZoom);
                assert.equal(sizedMap.getZoom(), 12);
                let markerPoint = window.L.DomUtil.getPosition(marker._icon);
                let placePoint = sizedMap.latLngToLayerPoint(place).round();
                assert.closeTo(markerPoint.x, placePoint.x, 1);
                assert.closeTo(markerPoint.y, placePoint.y, 1);
                done();
            }, 800);
        });
    });

    describe.skip('removing and then re-adding to a map', () => {
        let subject, scene;

        beforeEach((done) => {
            var counter = 0;
            subject = makeOne();
            scene  = subject.scene;
            sinon.spy(subject.scene, 'destroy');
            subject.on('init', () => {
                counter += 1;
                if (counter === 2) {
                    done();
                }
            });
            subject.addTo(map);
            subject.remove();
            subject.addTo(map);
        });

        it('destroys the initial scene', () => {
            sinon.assert.called(scene.destroy);
        });

        it('re-initializes a new scene', () => {
            assert.isTrue(subject.scene.initialized);
        });
    });

});
