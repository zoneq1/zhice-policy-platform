package com.zhice.policy.dashboard;

import com.zhice.policy.auth.AuthUser;
import java.util.Map;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/dashboard")
public class DashboardController {
  private final DashboardService dashboard;

  public DashboardController(DashboardService dashboard) {
    this.dashboard = dashboard;
  }

  @GetMapping("/overview")
  public Map<String, Object> overview(@AuthenticationPrincipal AuthUser user) {
    return dashboard.overview(user);
  }
}
