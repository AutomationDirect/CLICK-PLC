# node-red-contrib-c2nred-mqtt Changelog

All notable changes to this project will be doucmented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0).

## v0.2.2, 30 November 2026

### Security
- Fixed a remote denial of service (GHSA-xxqp-5qx8-gj5q / CVE-2026-63341). Any MQTT
  client could crash Node-RED with a PUBLISH, SUBSCRIBE or Will message whose topic had
  thousands of `/` levels: aedes' router (qlobber) threw an uncaught `too many words`
  error. Topics deeper than 100 levels are now rejected before they reach the router:
  such a PUBLISH is refused, such a SUBSCRIBE is denied (SUBACK 0x80), and a connection
  carrying such a Will is refused. Topics up to 100 levels behave exactly as before.
- Upstream fixed this in aedes 1.1.1, but that release requires Node.js >= 20 and the
  C2-NRED runs Node.js 14, so the same guard is applied in this node instead. aedes stays
  at 0.49.0, the newest release that supports Node 14.

### Added
- `test/aedes_topic_depth_spec.js` replays the advisory's attack vectors against the node.

## v0.2.1, 2 March 2026

### Added
- Fixed readme image

## v0.2.0, 2 March 2026

### Added
- New Icon/ Node Name

## v0.1.43, 08 August 2025

### Added
- Support for Memory + SQLite backing

### Removed
- Support for LevelDB backing
- Incorrect dependencies

## May 22, 2025, Initial commit

### Notable changes
- Initial commit
 
### Commits

