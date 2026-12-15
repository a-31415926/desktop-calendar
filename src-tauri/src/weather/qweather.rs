//! QWeather weather/v1 adapter. Units and fractional probabilities follow the official API.
use super::{get_json, Location, Settings};
use serde_json::{json, Value};

fn numeric(v: &Value) -> Option<f64> {
    v.as_f64().or_else(|| v.as_str()?.parse().ok()).filter(|n| n.is_finite())
}
fn scaled(v: &Value, scale: f64) -> Value {
    numeric(v).map(|n| json!(n * scale)).unwrap_or(Value::Null)
}
fn probability(v: &Value) -> Value {
    numeric(v).filter(|n| (0.0..=1.0).contains(n)).map(|n|json!(n*100.0)).unwrap_or(Value::Null)
}
fn code(v: &Value) -> i64 {
    numeric(v).map(|n| n as i64).unwrap_or(-1)
}
fn column(rows: &[Value], field: impl Fn(&Value) -> Value) -> Value {
    Value::Array(rows.iter().map(field).collect())
}

fn current_data(current: &Value) -> Result<Value, String> {
    if numeric(&current["temperature"]["value"]).is_none() || code(&current["condition"]["code"]) < 0 {
        return Err("和风实况数据不完整".into());
    }
    Ok(json!({
        "wind_direction": scaled(&current["wind"]["direction"]["degree"], 1.0),
        "wind_scale": scaled(&current["wind"]["scale"], 1.0),
        "uv_index": scaled(&current["uvIndex"], 1.0),
        "time": "", "temperature_2m": scaled(&current["temperature"]["value"], 1.0),
        "apparent_temperature": scaled(&current["feelsLike"]["value"], 1.0),
        "relative_humidity_2m": scaled(&current["humidity"], 100.0),
        "weather_code": code(&current["condition"]["code"]),
        "wind_speed_10m": scaled(&current["wind"]["speed"]["value"], if current["wind"]["speed"]["unit"] == "m/s" {3.6} else {1.0}),
        "is_day": -1
    }))
}

fn hourly_data(hourly: &Value) -> Result<Value, String> {
    let hours = hourly["hours"]
        .as_array()
        .filter(|a| !a.is_empty())
        .ok_or("和风小时预报为空或格式不完整")?;
    if hours.iter().any(|h| {
        h["forecastTime"].as_str().is_none()
            || numeric(&h["temperature"]["value"]).is_none()
            || code(&h["condition"]["code"]) < 0
    }) {
        return Err("和风小时预报数据不完整".into());
    }
    Ok(json!({
        "uv_index": column(hours, |h| scaled(&h["uvIndex"], 1.0)),
        "time": column(hours, |h| h["forecastTime"].clone()),
        "temperature_2m": column(hours, |h| scaled(&h["temperature"]["value"], 1.0)),
        "precipitation_probability": column(hours, |h| probability(&h["precipitation"]["probability"])),
        "precipitation": column(hours, |h| scaled(&h["precipitation"]["amount"]["value"], 1.0)),
        "weather_code": column(hours, |h| json!(code(&h["condition"]["code"])))
    }))
}

fn daily_data(daily: &Value) -> Result<Value, String> {
    let days =
        daily["days"].as_array().filter(|a| !a.is_empty()).ok_or("和风多日预报为空或格式不完整")?;
    if days.iter().any(|d| {
        d["forecastStartTime"].as_str().is_none()
            || numeric(&d["temperatureMax"]["value"]).is_none()
            || numeric(&d["temperatureMin"]["value"]).is_none()
            || code(&d["daytime"]["condition"]["code"]) < 0
    }) {
        return Err("和风多日预报数据不完整".into());
    }
    // Request localTime=true. Daily dates use solarNoon's local date; the period
    // itself can begin at 06:00 or 22:00 and must not determine the calendar day.
    let date = |d: &Value| -> String {
        d["astro"]["solarNoon"]
            .as_str()
            .or_else(|| d["astro"]["sunrise"].as_str())
            .or_else(|| d["daytime"]["forecastStartTime"].as_str())
            .unwrap_or("")
            .get(..10)
            .unwrap_or("")
            .to_string()
    };
    if days.iter().any(|d| date(d).len() != 10) {
        return Err("和风多日预报缺少日期信息".into());
    }
    Ok(json!({
        "wind_speed_10m_max": column(days, |d| {
            let wind = |period: &str| numeric(&d[period]["wind"]["speed"]["value"]).map(|v| v * if d[period]["wind"]["speed"]["unit"] == "m/s" {3.6} else {1.0});
            match (wind("daytime"), wind("nighttime")) { (Some(a),Some(b)) => json!(a.max(b)), _ => Value::Null }
        }),
        "uv_index_max": column(days, |d| scaled(&d["uvIndexMax"],1.0)),
        "time": column(days, |d| json!(date(d))),
        "weather_code": column(days, |d| json!(code(&d["daytime"]["condition"]["code"]))),
        "temperature_2m_max": column(days, |d| scaled(&d["temperatureMax"]["value"], 1.0)),
        "temperature_2m_min": column(days, |d| scaled(&d["temperatureMin"]["value"], 1.0)),
        "probability_day": column(days, |d| probability(&d["daytime"]["precipitation"]["probability"])),
        "probability_night": column(days, |d| probability(&d["nighttime"]["precipitation"]["probability"])),
        "precipitation_probability_max": column(days, |d| {
            let a = numeric(&d["daytime"]["precipitation"]["probability"]);
            let b = numeric(&d["nighttime"]["precipitation"]["probability"]);
            match (a,b) {
                (Some(a), Some(b)) if (0.0..=1.0).contains(&a) && (0.0..=1.0).contains(&b) => json!(a.max(b)*100.0),
                _ => Value::Null
            }
        }),
        "sunrise": column(days, |d| json!(d["astro"]["sunrise"].as_str().unwrap_or(""))),
        "sunset": column(days, |d| json!(d["astro"]["sunset"].as_str().unwrap_or("")))
    }))
}

type Response = (Result<Value, String>, u64);
async fn timed(request: reqwest::RequestBuilder) -> Response {
    let result = get_json(request).await;
    (result, super::now())
}

// A missing section has no timestamp and no fabricated readings. A complete
// failure keeps the previous cache, which the caller marks as stale.
fn combine(current: Response, hourly: Response, daily: Response) -> Result<Value, String> {
    let mut result = json!({
        "current": null,
        "hourly": {"time":[],"temperature_2m":[],"precipitation_probability":[],"precipitation":[],"weather_code":[]},
        "daily": {"time":[],"weather_code":[],"temperature_2m_max":[],"temperature_2m_min":[],
                  "precipitation_probability_max":[],"sunrise":[],"sunset":[]},
        "sectionErrors": {}, "fetchedAt": {}
    });
    let mut attrs = Vec::new();
    let sections: [(&str, Response, fn(&Value) -> Result<Value, String>); 3] = [
        ("current", current, current_data),
        ("hourly", hourly, hourly_data),
        ("daily", daily, daily_data),
    ];
    for (name, (response, fetched_at), normalize) in sections {
        match response.and_then(|raw| {
            let data = normalize(&raw)?;
            if let Some(items) = raw["metadata"]["attributions"].as_array() {
                attrs.extend(items.iter().filter_map(Value::as_str).map(str::to_owned));
            }
            Ok(data)
        }) {
            Ok(data) => {
                result[name] = data;
                result["fetchedAt"][name] = json!(fetched_at);
            }
            Err(error) => result["sectionErrors"][name] = json!(error),
        }
    }
    if result["fetchedAt"] == json!({}) {
        return Err(result["sectionErrors"]["current"].as_str().unwrap_or("天气获取失败").into());
    }
    result["attributions"] = json!(attrs);
    Ok(result)
}

pub(super) async fn fetch(
    client: &reqwest::Client,
    settings: &Settings,
    location: &Location,
    secret: &str,
) -> Result<Value, String> {
    let endpoint = |kind: &str| {
        format!(
            "https://{}/weather/v1/{}/{:.2}/{:.2}",
            settings.host, kind, location.latitude, location.longitude
        )
    };
    let request = |kind: &str| {
        client
            .get(endpoint(kind))
            .header("X-QW-Api-Key", secret)
            .query(&[("localTime", "true"), ("lang", "zh")])
    };
    let (current, hourly, daily) = tokio::join!(
        timed(request("current")),
        timed(request("hourly").query(&[("hours", "24")])),
        timed(request("daily").query(&[("days", "7")]))
    );
    combine(current, hourly, daily)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn normalize(c: &Value, h: &Value, d: &Value) -> Result<Value, String> {
        combine((Ok(c.clone()), 11), (Ok(h.clone()), 12), (Ok(d.clone()), 13))
    }
    #[test]
    fn probability_preserves_missing_zero_and_small_positive_values() {
        assert!(probability(&Value::Null).is_null());
        assert!(probability(&json!(2)).is_null());
        assert_eq!(probability(&json!(0)),0.0);
        assert_eq!(probability(&json!(0.004)),0.4);
    }
    #[test]
    fn v1_units_dates_and_missing_values_are_preserved() {
        let c = json!({"uvIndex":1,"temperature":{"value":21.5},"condition":{"code":"305"},"humidity":0.7,"wind":{"direction":{"degree":45},"scale":2,"speed":{"value":2,"unit":"m/s"}}});
        let h = json!({"hours":[{"forecastTime":"2026-10-20T09:00+08:00","temperature":{"value":22},"condition":{"code":"306"},"uvIndex":3,"precipitation":{"probability":0.65}}]});
        let d = json!({"days":[{"forecastStartTime":"2026-10-19T22:00+08:00","astro":{"solarNoon":"2026-10-20T12:00+08:00"},"uvIndexMax":4,"temperatureMax":{"value":25},"temperatureMin":{"value":17},"daytime":{"condition":{"code":"307"},"precipitation":{"probability":0.8}},"nighttime":{"precipitation":{"probability":0.2}}}]});
        let v = normalize(&c, &h, &d).unwrap();
        assert_eq!(v["current"]["uv_index"],1.0);
        assert_eq!(v["current"]["wind_direction"],45.0);
        assert_eq!(v["current"]["wind_scale"],2.0);
        assert_eq!(v["hourly"]["uv_index"][0],3.0);
        assert_eq!(v["daily"]["uv_index_max"][0],4.0);
        let mut missing=c.clone(); missing.as_object_mut().unwrap().remove("uvIndex");
        assert!(normalize(&missing,&h,&d).unwrap()["current"]["uv_index"].is_null());
        missing["uvIndex"]=json!(0);
        assert_eq!(normalize(&missing,&h,&d).unwrap()["current"]["uv_index"],0.0);
        assert_eq!(v["daily"]["time"][0], "2026-10-20");
        assert_eq!(v["hourly"]["precipitation_probability"][0], 65.0);
        assert_eq!(v["daily"]["precipitation_probability_max"][0], 80.0);
        assert_eq!(v["daily"]["probability_day"][0], 80.0);
        assert_eq!(v["daily"]["probability_night"][0], 20.0);
        let mut missing_night = d.clone();
        missing_night["days"][0]["nighttime"] = Value::Null;
        let one = daily_data(&missing_night).unwrap();
        assert!(one["probability_night"][0].is_null());
        assert!(one["precipitation_probability_max"][0].is_null());
        assert_eq!(v["current"]["relative_humidity_2m"], 70.0);
        assert_eq!(v["current"]["wind_speed_10m"], 7.2);
        assert!(v["current"]["apparent_temperature"].is_null());
        let partial = normalize(&json!({}), &h, &d).unwrap();
        assert!(partial["current"].is_null());
        assert!(partial["sectionErrors"]["current"].is_string());
        assert_eq!(partial["daily"]["time"][0], "2026-10-20");
        let partial = combine((Ok(c), 11), (Err("timeout".into()), 12), (Ok(d), 13)).unwrap();
        assert_eq!(partial["current"]["temperature_2m"], 21.5);
        assert_eq!(partial["hourly"]["time"], json!([]));
        assert_eq!(partial["sectionErrors"]["hourly"], "timeout");
        assert_eq!(partial["fetchedAt"], json!({"current":11, "daily":13}));
        assert!(normalize(&json!({}), &json!({}), &json!({})).is_err());
    }
}
