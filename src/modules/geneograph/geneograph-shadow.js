/* Board shadow inheritance and effective object shadows. */

// The soft shadow under a canvas item, as stacked layers of [downward offset, spread,
// opacity], widest first. Together they come close to the page cards'
// 0 10px 28px shadow, so an item looks the same painted, as a page card and exported.
const GENEO_SHADOW_LAYERS = Object.freeze([[10, 12, .03], [9, 8, .045], [8, 4, .06], [6, 1, .08]]);
function geneoShadowOverride(value)
{
    return typeof value === 'boolean' ? value : null;
}

function geneoDefaultShadowForNode(node, fill)
{
    if (node?.type === 'sticky')
        return fill?.enabled !== false && Number(fill?.opacity ?? 100) > 0;
    return ['person', 'image', 'panel', 'place'].includes(node?.type);
}

function geneoEffectiveNodeShadow(node, diagram, fill = node?.appearance?.fill)
{
    const override = geneoShadowOverride(node?.appearance?.shadowEnabled);
    if (override !== null) return override;
    return diagram?.canvas?.shadowEnabled !== false && geneoDefaultShadowForNode(node, fill);
}

function geneoSharedNodeShadow(nodes, diagram, fillForNode = node => node.appearance?.fill)
{
    if (!nodes.length) return null;
    const values = nodes.map(node => geneoEffectiveNodeShadow(node, diagram, fillForNode(node)));
    return values.every(value => value === values[0]) ? values[0] : null;
}

if (typeof module !== 'undefined' && module.exports)
    module.exports = { GENEO_SHADOW_LAYERS, geneoShadowOverride, geneoDefaultShadowForNode, geneoEffectiveNodeShadow, geneoSharedNodeShadow };
