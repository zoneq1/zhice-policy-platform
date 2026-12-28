package com.zhice.policy;

import org.mybatis.spring.annotation.MapperScan;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableAsync;

@SpringBootApplication
@MapperScan("com.zhice.policy.mapper")
@EnableAsync
public class ZhiceApplication {
  public static void main(String[] args) {
    SpringApplication.run(ZhiceApplication.class, args);
  }
}
