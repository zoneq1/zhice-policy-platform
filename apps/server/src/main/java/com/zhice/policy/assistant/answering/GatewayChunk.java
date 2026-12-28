package com.zhice.policy.assistant.answering;

public record GatewayChunk(String type, String text, String provider, boolean cached,
                           Boolean fallback, String message) {
  public static GatewayChunk delta(String text) {
    return new GatewayChunk("delta", text, null, false, null, null);
  }

  public static GatewayChunk meta(String provider, boolean cached, Boolean fallback, String message) {
    return new GatewayChunk("meta", null, provider, cached, fallback, message);
  }

  public static GatewayChunk reset(String message) {
    return new GatewayChunk("reset", null, null, false, null, message);
  }
}
