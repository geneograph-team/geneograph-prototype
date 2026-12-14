// Geneograph person dialog: what the shared possible matches panel shows on the canvas.

function geneoPersonPossibleMatchContext(options = {})
{
    const relative = options.relative;
    const anchorNode = relative?.anchorNodeId ? getGeneographNode(relative.anchorNodeId) : null;
    const anchorPerson = anchorNode?.type === 'person' ? getGeneographPerson(anchorNode.personId) : null;
    return {
        projectId: selectedGeneographBoard()?.projectId || currentProjectId(),
        anchorPersonId: anchorPerson?.treePersonId || '',
        relationshipType: relative ? geneoRelativeCategory(relative.type) : '',
        texts: {
            subtitle: geneoText('personDialog.similarPeople'),
            enterName: geneoText('personDialog.enterNameToCheck'),
            noMatches: geneoText('personDialog.noMatches'),
            action: relative ? i18nT('people:relationships.connectSelected') : geneoText('personDialog.addSelected'),
            confirm: i18nT(relative ? 'shared:picker.connect' : 'people:common.add')
        },
        onConfirm: () => commitGeneographPersonPossibleMatch(options)
    };
}
