// App data never leaves the phone through Android backup (AAP-67): no
// cloud backup and no transfer to a new phone. allowBackup="false" alone
// is not enough: from Android 12, on phones of some makers it stops only
// the cloud backup, and the transfer to a new phone follows the data
// extraction rules, which here exclude everything.
const fs = require('fs');
const path = require('path');
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

const RULES = 'data_extraction_rules';

// Android goes through each domain on its own, so every one is excluded:
// internal storage, external storage and device-protected storage.
const DOMAINS = [
  'root',
  'file',
  'database',
  'sharedpref',
  'external',
  'device_root',
  'device_file',
  'device_database',
  'device_sharedpref',
];

const excludeAll = DOMAINS.map((domain) => `    <exclude domain="${domain}" path="." />`).join('\n');

const RULES_XML = `<?xml version="1.0" encoding="utf-8"?>
<!-- Android 12 and higher. Written by plugins/with-no-backup.js. -->
<data-extraction-rules>
  <cloud-backup>
${excludeAll}
  </cloud-backup>
  <device-transfer>
${excludeAll}
  </device-transfer>
</data-extraction-rules>
`;

function withNoBackup(config) {
  config = withAndroidManifest(config, (config) => {
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(config.modResults);
    // Up to Android 11: no backup and no transfer.
    application.$['android:allowBackup'] = 'false';
    // From Android 12.
    application.$['android:dataExtractionRules'] = `@xml/${RULES}`;
    return config;
  });
  return withDangerousMod(config, [
    'android',
    async (config) => {
      const dir = path.join(config.modRequest.platformProjectRoot, 'app/src/main/res/xml');
      await fs.promises.mkdir(dir, { recursive: true });
      await fs.promises.writeFile(path.join(dir, `${RULES}.xml`), RULES_XML);
      return config;
    },
  ]);
}

module.exports = withNoBackup;
