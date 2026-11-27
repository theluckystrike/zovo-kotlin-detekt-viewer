'use strict';
module.exports = {
  prefix: 'zovoKtdetekt',
  triesKey: 'zovoKtdetekt.proTrial',
  slot: '#protools',
  tools: [
    { id: 'auditKotlinConfig', title: 'Audit Kotlin Detekt and ProGuard', command: 'zovoKtdetekt.auditKotlinConfig' },
    { id: 'diffKotlinConfig', title: 'Compare two Kotlin config files', command: 'zovoKtdetekt.diffKotlinConfig' },
    { id: 'exportKotlinInventory', title: 'Export Kotlin rule inventory', command: 'zovoKtdetekt.exportKotlinInventory' },
  ],
};
