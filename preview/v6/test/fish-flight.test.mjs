import test from 'node:test';
import assert from 'node:assert/strict';
import {segmentDistance,faceClearanceShift,catchArc,catchSide} from '../src/fish-flight.js';
test('얼굴을 가리는 등줄기는 양쪽 방향에서 안전한 거리로 밀려난다',()=>{for(const side of [-1,1])for(const a of [{x:-.6,y:0},{x:.5,y:-.7},{x:0,y:.2}])for(const b of [{x:.6,y:0},{x:-.4,y:.6},{x:.3,y:-.1}]){const h={x:0,y:0},r=1.4,s=faceClearanceShift(h,a,b,r,side);assert.ok(s*side>=0);assert.ok(segmentDistance(h,{x:a.x+s,y:a.y},{x:b.x+s,y:b.y})>=r);}});
test('안전한 궤적을 밀지 않고 마지막에는 가슴 높이로 복귀한다',()=>{assert.equal(faceClearanceShift({x:0,y:0},{x:-2,y:2},{x:2,y:2},1,1),0);assert.equal(catchArc(0,1.6),0);assert.equal(catchArc(.83,1.6),0);assert.equal(catchArc(1,1.6),0);assert.ok(Math.abs(catchSide(1))<1e-9);});
