package com.zhice.policy.config;

import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** OpenAPI 3 文档：Swagger UI 位于 /swagger-ui.html，JSON 位于 /v3/api-docs。 */
@Configuration
public class OpenApiConfig {
  @Bean
  public OpenAPI zhiceOpenApi() {
    return new OpenAPI().info(new Info()
        .title("知策 · 校园制度问答 API")
        .version("1.0.0")
        .description("Spring Boot 3 后端：JWT 鉴权、制度版本、设计模式、SSE 智能问答与审计。"
            + " 除登录、注册、健康检查和设计模式说明外，其余接口需要 Bearer Token。"))
        .components(new Components().addSecuritySchemes("bearerAuth",
            new SecurityScheme()
                .type(SecurityScheme.Type.HTTP)
                .scheme("bearer")
                .bearerFormat("JWT")
                .description("登录后填入返回的 token；Swagger UI 会自动添加 Bearer 前缀。")))
        .addSecurityItem(new SecurityRequirement().addList("bearerAuth"));
  }
}
