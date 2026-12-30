import assert from 'node:assert/strict';
import test from 'node:test';
import { zipSync, strToU8 } from 'fflate';
import { inspectModelFile } from './glbLoader';
import { isZipArchiveFile } from './modelPackUnzip';

const MINIMAL_USDA = `#usda 1.0
(
    defaultPrim = "Sandcrawler"
    upAxis = "Y"
)

def Xform "Sandcrawler"
{
    def Mesh "Hull"
    {
        int[] faceVertexCounts = [3, 3]
        int[] faceVertexIndices = [0, 1, 2, 0, 2, 3]
        point3f[] points = [(0, 0, 0), (10, 0, 0), (10, 6, 0), (0, 6, 0)]
    }
}
`;

test('isZipArchiveFile excludes .usdz packages even with PK zip magic header', () => {
  const pkHead = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x0a, 0x00]);
  const usdzFile = new File([pkHead], 'sandcrawler.usdz', { type: 'model/vnd.usdz+zip' });
  const zipFile = new File([pkHead], 'props_pack.zip', { type: 'application/zip' });
  assert.equal(isZipArchiveFile(usdzFile, pkHead), false);
  assert.equal(isZipArchiveFile(zipFile, pkHead), true);
});

test('inspectModelFile parses minimal .usdz archive with USDLoader into static geometry', async () => {
  const usdzBytes = zipSync({
    'sandcrawler.usda': strToU8(MINIMAL_USDA),
  }, { level: 0 });
  const buf = usdzBytes.buffer.slice(usdzBytes.byteOffset, usdzBytes.byteOffset + usdzBytes.byteLength);
  const info = await inspectModelFile(buf, 'sandcrawler.usdz');
  assert.equal(info.format, 'usdz');
  assert.equal(info.triangles, 2);
  assert.equal(info.boneNames.length, 0);
  assert.equal(info.clipNames.length, 0);
  assert.ok(info.dimensions[0] >= 9.9, `expected width ~10, got ${info.dimensions[0]}`);
  assert.ok(info.dimensions[1] >= 5.9, `expected height ~6, got ${info.dimensions[1]}`);
});
