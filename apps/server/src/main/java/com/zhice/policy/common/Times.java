package com.zhice.policy.common;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;

public final class Times {
  private static final ZoneId ZONE = ZoneId.of("Asia/Shanghai");

  private Times() {}

  public static String now() {
    return Instant.now().toString();
  }

  public static LocalDate localDate(String isoTimestamp) {
    return Instant.parse(isoTimestamp).atZone(ZONE).toLocalDate();
  }

  public static String startOfDayUtc(LocalDate date) {
    ZonedDateTime local = date.atStartOfDay(ZONE);
    return local.toInstant().toString();
  }

  public static LocalDate today() {
    return LocalDate.now(ZONE);
  }
}
