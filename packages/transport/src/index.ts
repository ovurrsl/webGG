export {
  calculateReportByteLength,
  detectBestChannelKind,
  inspectHidCollections,
  listAvailableChannels,
  padPayload,
  resolveChannelLayout,
} from "./descriptor.js";
export {
  createHardwareFixtureTransport,
  type HardwareFixtureName,
  type MockAutoResponder,
  MockTransport,
  type MockTransportConfig,
  type RecordedReport,
} from "./mock-transport.js";
export {
  type ChannelLayout,
  type CollectionInspectionRow,
  type DescriptorSummary,
  HID_USAGE_PAGE,
  HID_USAGE_VENDOR_DEFAULT,
  type HidChannelKind,
  type InputReportFrame,
  type InputReportListener,
  type ITransport,
  type ReportLayout,
  STEELSERIES_VENDOR_ID,
  TransportError,
  type TransportErrorCode,
} from "./types.js";
export {
  getGrantedSteelSeriesDevices,
  isWebHidSupported,
  listDeviceChannels,
  type RequestSteelSeriesDeviceOptions,
  requestSteelSeriesDevice,
  subscribeWebHidHotplug,
  type WebHidHotplugHandlers,
  WebHidTransport,
} from "./webhid-transport.js";
