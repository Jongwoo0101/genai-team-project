package com.worksight.api;

import com.worksight.api.entity.Member;
import com.worksight.api.enums.Role;
import com.worksight.api.repository.MemberRepository;
import com.worksight.api.security.JwtProvider;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class WorksightApiApplicationTests {

    @LocalServerPort
    private int port;

    @Autowired
    private MemberRepository memberRepository;

    @Autowired
    private JwtProvider jwtProvider;

    @Test
    void contextLoadsAndJwtSignVerifyWorks() {
        Member saved = memberRepository.save(Member.builder()
                .username("smoke-user")
                .password("encoded")
                .role(Role.EMPLOYEE)
                .build());

        String token = jwtProvider.generateAccessToken(saved);

        assertThat(jwtProvider.isValid(token)).isTrue();
        assertThat(jwtProvider.isAccessToken(token)).isTrue();
        assertThat(jwtProvider.getUserId(token)).isEqualTo(saved.getId());
    }

    @Test
    void signupAndLoginEndpointsWorkEndToEnd() throws Exception {
        HttpClient client = HttpClient.newHttpClient();
        String baseUrl = "http://localhost:" + port;

        HttpRequest signupReq = HttpRequest.newBuilder()
                .uri(URI.create(baseUrl + "/api/members/signup"))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(
                        "{\"username\":\"boot4-manager\",\"password\":\"secret123\",\"role\":\"MANAGER\"}"
                ))
                .build();
        HttpResponse<String> signupRes = client.send(signupReq, HttpResponse.BodyHandlers.ofString());
        assertThat(signupRes.statusCode()).isEqualTo(200);
        assertThat(signupRes.body()).contains("\"username\":\"boot4-manager\"");

        HttpRequest loginReq = HttpRequest.newBuilder()
                .uri(URI.create(baseUrl + "/api/members/login"))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(
                        "{\"username\":\"boot4-manager\",\"password\":\"secret123\"}"
                ))
                .build();
        HttpResponse<String> loginRes = client.send(loginReq, HttpResponse.BodyHandlers.ofString());
        assertThat(loginRes.statusCode()).isEqualTo(200);
        assertThat(loginRes.body()).contains("\"token\":");
        assertThat(loginRes.body()).contains("\"refreshToken\":");
    }
}
